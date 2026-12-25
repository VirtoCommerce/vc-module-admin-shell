/**
 * The platform's security check (captcha, vc-module-captcha) for the requests it protects: the sign-in with a password
 * and the password reset request. When the platform refuses a request for a check (403 CAPTCHA_REQUIRED or
 * CAPTCHA_INVALID with the widget to show), the check opens and the request is sent once more with its token in
 * X-Captcha-Token. vc-shell's API clients send through window.fetch, so the check works for its own pages too.
 */
import { createApp, h } from "vue";
import CaptchaDialog from "./CaptchaDialog.vue";
import type { CaptchaChallenge } from "./providers";

const RETRYABLE = ["CAPTCHA_REQUIRED", "CAPTCHA_INVALID"];

type Translate = (key: string) => string;

let translate: Translate = (key) => key;
let language: () => string = () => "en";
// checks are shown one at a time: a second refusal waits for the first dialog
let pending: Promise<unknown> = Promise.resolve();
// the last refusal the user didn't pass (closed or failed), for the form that sent the request to explain
let lastRefusal: string | undefined;

/** The captcha code of the last refusal the check didn't pass, once; undefined when there was none. */
export function takeCaptchaRefusal() {
  const code = lastRefusal;
  lastRefusal = undefined;
  return code;
}

function show(challenge: CaptchaChallenge) {
  return new Promise<string | null>((resolve) => {
    const host = document.createElement("div");
    const previousFocus = document.activeElement as HTMLElement | null;
    // the page behind the dialog is out of reach for the keyboard and screen readers while the check is open
    const behind = [...document.body.children].filter((e) => e !== host && !(e as HTMLElement).inert) as HTMLElement[];
    document.body.appendChild(host);
    behind.forEach((e) => (e.inert = true));

    const app = createApp({
      render: () =>
        h(CaptchaDialog, {
          challenge,
          language: language(),
          t: translate,
          onDone: (token: string | null) => {
            app.unmount();
            host.remove();
            behind.forEach((e) => (e.inert = false));
            previousFocus?.focus?.();
            resolve(token);
          },
        }),
    });
    app.mount(host);
  });
}

/** Opens the check for challenge; resolves with the token, or null when the user closes it. */
export function requestCaptchaToken(challenge: CaptchaChallenge): Promise<string | null> {
  if (!challenge?.siteKey) return Promise.resolve(null);
  const result = pending.then(() => show(challenge));
  pending = result.catch(() => undefined);
  return result;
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

export function installCaptcha(options: { t: Translate; locale: () => string }) {
  translate = options.t;
  language = options.locale;

  const original = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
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

    const token = await requestCaptchaToken(refusal.challenge);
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
