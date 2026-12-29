/**
 * The platform's security check (captcha, vc-module-captcha) for the requests it protects: the sign-in with a password
 * and the password reset request. When the platform refuses a request for a check (403 CAPTCHA_REQUIRED or
 * CAPTCHA_INVALID with the widget to show), the check opens and the request is sent once more with its token in
 * X-Captcha-Token. vc-shell's API clients send through window.fetch, so the check works for its own pages too.
 */
import { createApp, h } from "vue";
import CaptchaDialog from "./CaptchaDialog.vue";
import type { CaptchaChallenge } from "./providers";
import { withCaptcha } from "./refusals";

export { clearCaptchaRefusal, createForgotPassword, takeCaptchaError } from "./refusals";

type Translate = (key: string) => string;

let translate: Translate = (key) => key;
let language: () => string = () => "en";
// checks are shown one at a time: a second refusal waits for the first dialog
let pending: Promise<unknown> = Promise.resolve();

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

export function installCaptcha(options: { t: Translate; locale: () => string }) {
  translate = options.t;
  language = options.locale;

  window.fetch = withCaptcha(window.fetch.bind(window), requestCaptchaToken);
}
