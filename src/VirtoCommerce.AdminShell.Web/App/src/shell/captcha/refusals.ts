/**
 * What the shell does when the platform refuses a request for a security check: the fetch wrapper that repeats the
 * request with the check's token, and the message for the form that sent it. Only types are imported here, so the tests
 * (tests/captcha.test.mts) load the file without a browser.
 */
import type { CaptchaChallenge } from "./providers";

const RETRYABLE = ["CAPTCHA_REQUIRED", "CAPTCHA_INVALID"];

type Translate = (key: string) => string;

// the last refusal the user didn't pass (closed or failed), for the form that sent the request to explain
let lastRefusal: string | undefined;

/** Forgets the refusal of an earlier request; a form calls it before it sends its own. */
export function clearCaptchaRefusal() {
  lastRefusal = undefined;
}

/** The message for the last refusal the check didn't pass, once; undefined when there was none. */
export function takeCaptchaError(t: Translate) {
  const code = lastRefusal;
  lastRefusal = undefined;
  if (!code) return undefined;
  return t(code === "CAPTCHA_UNAVAILABLE" ? "SHELL.CAPTCHA.ERRORS.UNAVAILABLE" : "SHELL.CAPTCHA.ERRORS.FAILED");
}

async function readRefusal(response: Response) {
  if (response.status !== 403 && response.status !== 503) return undefined;
  if (!(response.headers.get("content-type") ?? "").includes("json")) return undefined;
  try {
    const body = await response.clone().json();
    const code = typeof body?.code === "string" ? body.code.toUpperCase() : "";
    return code.startsWith("CAPTCHA_") ? { code, challenge: body.captcha as CaptchaChallenge | undefined } : undefined;
  } catch {
    return undefined;
  }
}

function isOwnRequest(input: RequestInfo | URL) {
  try {
    const url = input instanceof Request ? input.url : input;
    return new URL(url, document.baseURI).origin === window.location.origin;
  } catch {
    // not an address: fetch itself reports it
    return false;
  }
}

/** fetch that asks requestToken for a token when the platform refuses a request, and sends the request once more. */
export function withCaptcha(
  original: typeof fetch,
  requestToken: (challenge: CaptchaChallenge) => Promise<string | null>,
): typeof fetch {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    // another host can't ask for the platform's check, nor get its token
    if (!isOwnRequest(input)) return original(input, init);

    // the request is kept before it is sent: its body can be read only once
    const request = new Request(input, init);
    const retry = request.clone();
    const response = await original(request);

    const refusal = await readRefusal(response);
    if (!refusal) return response;
    if (!RETRYABLE.includes(refusal.code) || !refusal.challenge) {
      lastRefusal = refusal.code;
      return response;
    }

    const token = await requestToken(refusal.challenge);
    if (!token) {
      lastRefusal = refusal.code;
      return response;
    }
    retry.headers.set("X-Captcha-Token", token);
    const second = await original(retry);
    const again = await readRefusal(second);
    if (again) lastRefusal = again.code;
    return second;
  };
}

/**
 * forgotPassword for vc-shell's page, which says the e-mail is sent unless this throws. vc-shell's own request returns a
 * failure instead of throwing it.
 */
export function createForgotPassword(send: (loginOrEmail: string) => Promise<{ succeeded: boolean }>, t: Translate) {
  return async ({ loginOrEmail }: { loginOrEmail: string }) => {
    clearCaptchaRefusal();
    const result = await send(loginOrEmail);
    if (!result.succeeded) throw new Error(takeCaptchaError(t) ?? t("SHELL.FORGOT_PASSWORD.FAILED"));
  };
}
