// The platform's security check on the shell's requests (src/shell/captcha/refusals.ts).
// Runs on Node's own test runner, which strips the TypeScript types itself: node --test tests/
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  clearCaptchaRefusal,
  createForgotPassword,
  takeCaptchaError,
  withCaptcha,
} from "../src/shell/captcha/refusals.ts";

const ORIGIN = "https://platform.example";
const LOGIN = `${ORIGIN}/api/platform/security/login`;
const t = (key: string) => key;

Object.assign(globalThis, {
  window: { location: { origin: ORIGIN } },
  document: { baseURI: `${ORIGIN}/apps/admin-shell/` },
});

const refusal = (code: string, status = 403) =>
  new Response(JSON.stringify({ code, captcha: { provider: "Simulator", siteKey: "key", action: "sign-in" } }), {
    status,
    headers: { "content-type": "application/problem+json" },
  });

/** a wrapped fetch: answers in turn, records what was sent and how many checks were shown */
function setup(responses: Response[], token: string | null = "token") {
  const sent: Array<{ args: unknown[]; body?: string; token?: string | null }> = [];
  const state = { sent, checks: 0 };
  const original = (async (...args: unknown[]) => {
    const request = args[0] instanceof Request ? args[0] : undefined;
    sent.push({ args, body: await request?.text(), token: request?.headers.get("X-Captcha-Token") });
    return responses[sent.length - 1];
  }) as typeof fetch;
  const wrapped = withCaptcha(original, async () => {
    state.checks++;
    return token;
  });
  return Object.assign(state, { fetch: wrapped });
}

const post = (body = "a=1") => ({ method: "POST", body });

beforeEach(clearCaptchaRefusal);

test("a refused request is repeated with the token and the same body", async () => {
  const app = setup([refusal("CAPTCHA_REQUIRED"), new Response("ok")]);
  const response = await app.fetch(LOGIN, post());
  assert.equal(await response.text(), "ok");
  assert.deepEqual(
    app.sent.map((x) => [x.body, x.token]),
    [
      ["a=1", null],
      ["a=1", "token"],
    ],
  );
  assert.equal(takeCaptchaError(t), undefined);
});

test("the request is repeated only once, also when the token is refused", async () => {
  const app = setup([refusal("CAPTCHA_REQUIRED"), refusal("CAPTCHA_INVALID")]);
  assert.equal((await app.fetch(LOGIN, post())).status, 403);
  assert.equal(app.sent.length, 2);
  assert.equal(app.checks, 1);
  assert.equal(takeCaptchaError(t), "SHELL.CAPTCHA.ERRORS.FAILED");
});

test("an unavailable provider: no check and no repeat", async () => {
  const app = setup([refusal("CAPTCHA_UNAVAILABLE", 503)]);
  assert.equal((await app.fetch(LOGIN, post())).status, 503);
  assert.equal(app.sent.length, 1);
  assert.equal(app.checks, 0);
  assert.equal(takeCaptchaError(t), "SHELL.CAPTCHA.ERRORS.UNAVAILABLE");
});

test("a request to another origin goes through untouched", async () => {
  const answer = refusal("CAPTCHA_REQUIRED");
  const app = setup([answer]);
  const url = "https://other.example/api";
  const init = post();
  assert.equal(await app.fetch(url, init), answer);
  assert.equal(app.sent.length, 1);
  assert.equal(app.sent[0].args[0], url);
  assert.equal(app.sent[0].args[1], init);
  assert.equal(app.checks, 0);
  assert.equal(takeCaptchaError(t), undefined);
});

test("another origin given as a Request: the same object is sent, its body unread", async () => {
  const request = new Request("https://other.example/api", post());
  let sent: unknown;
  const wrapped = withCaptcha(
    (async (input: unknown) => {
      sent = input;
      return new Response("ok");
    }) as typeof fetch,
    async () => assert.fail("no check"),
  );
  await wrapped(request);
  assert.equal(sent, request);
  assert.equal(request.bodyUsed, false);
});

/** vc-shell's requestPasswordReset: a failed answer is returned, not thrown */
const sender = (fetcher: typeof fetch) => async (login: string) => ({
  succeeded: (await fetcher(`${ORIGIN}/api/platform/security/users/${login}/requestpasswordreset`, post(""))).ok,
});

test("forgot password: throws when the check is closed", async () => {
  const app = setup([refusal("CAPTCHA_REQUIRED")], null);
  const forgotPassword = createForgotPassword(sender(app.fetch), t);
  await assert.rejects(forgotPassword({ loginOrEmail: "a" }), { message: "SHELL.CAPTCHA.ERRORS.FAILED" });
});

test("forgot password: throws when the provider is unavailable", async () => {
  const app = setup([refusal("CAPTCHA_UNAVAILABLE", 503)]);
  const forgotPassword = createForgotPassword(sender(app.fetch), t);
  await assert.rejects(forgotPassword({ loginOrEmail: "a" }), { message: "SHELL.CAPTCHA.ERRORS.UNAVAILABLE" });
});

test("forgot password: another failure has its own message, not an earlier request's captcha one", async () => {
  const app = setup([refusal("CAPTCHA_UNAVAILABLE", 503), new Response(null, { status: 500 })]);
  await app.fetch(LOGIN, post());
  const forgotPassword = createForgotPassword(sender(app.fetch), t);
  await assert.rejects(forgotPassword({ loginOrEmail: "a" }), { message: "SHELL.FORGOT_PASSWORD.FAILED" });
});

test("forgot password: a passed check resolves", async () => {
  const app = setup([refusal("CAPTCHA_REQUIRED"), new Response(null, { status: 200 })]);
  await assert.doesNotReject(createForgotPassword(sender(app.fetch), t)({ loginOrEmail: "a" }));
});
