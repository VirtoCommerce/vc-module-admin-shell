import { renderAltcha } from "./altcha";

/**
 * The providers' widgets for the security check. Only the provider the platform named is loaded, and only when a check
 * is needed: the script comes from the provider itself, and for ALTCHA from our own build.
 */
export interface CaptchaChallenge {
  code?: string;
  provider: string;
  siteKey: string;
  action?: string;
}

export interface Callbacks {
  onToken: (token: string) => void;
  onExpired: () => void;
  onError: () => void;
}

type WidgetApi = {
  render: (container: HTMLElement, options: Record<string, unknown>) => string | number;
  remove: (id: string | number) => void;
};

declare global {
  interface Window {
    turnstile?: WidgetApi;
    hcaptcha?: WidgetApi;
    grecaptcha?: { ready: (cb: () => void) => void; execute: (key: string, o: { action?: string }) => Promise<string> };
  }
}

const scripts = new Map<string, Promise<void>>();

function loadScript(src: string) {
  let loading = scripts.get(src);
  if (!loading) {
    loading = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        // a failed script can be tried again (the dialog's Retry)
        scripts.delete(src);
        script.remove();
        reject(new Error(`Could not load ${src}`));
      };
      document.head.appendChild(script);
    });
    scripts.set(src, loading);
  }
  return loading;
}

/** Renders the provider's widget into container; resolves with a function that removes it. */
export async function renderWidget(
  container: HTMLElement,
  challenge: CaptchaChallenge,
  language: string,
  callbacks: Callbacks,
): Promise<(() => void) | undefined> {
  const options = {
    sitekey: challenge.siteKey,
    callback: callbacks.onToken,
    "expired-callback": callbacks.onExpired,
    "error-callback": callbacks.onError,
  };
  // vc-shell marks the theme on <html> (shell/themeMode.ts)
  const dark = document.documentElement.dataset.theme === "dark";

  switch (challenge.provider) {
    case "Turnstile": {
      await loadScript("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit");
      const api = window.turnstile!;
      const id = api.render(container, {
        ...options,
        action: challenge.action,
        theme: dark ? "dark" : "light",
        language,
      });
      return () => api.remove(id);
    }
    case "HCaptcha": {
      // one script for every language: the language goes to the widget
      await loadScript("https://js.hcaptcha.com/1/api.js?render=explicit");
      const api = window.hcaptcha!;
      const id = api.render(container, { ...options, hl: language, theme: dark ? "dark" : "light" });
      return () => api.remove(id);
    }
    case "ReCaptchaV3": {
      await loadScript(`https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(challenge.siteKey)}`);
      const api = window.grecaptcha!;
      await new Promise<void>((resolve) => api.ready(resolve));
      callbacks.onToken(await api.execute(challenge.siteKey, { action: challenge.action }));
      return undefined;
    }
    case "Altcha":
      return renderAltcha(container, challenge, language, dark, callbacks);
    default:
      throw new Error(`Unknown captcha provider ${challenge.provider}`);
  }
}
