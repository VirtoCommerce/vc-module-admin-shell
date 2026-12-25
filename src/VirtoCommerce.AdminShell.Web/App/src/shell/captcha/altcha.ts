/**
 * The ALTCHA widget: it asks our own platform for a task and solves it at once, without a click. No request leaves for
 * a third party. The build without inlined workers and styles: both come as files of our own origin, which a strict
 * CSP can allow.
 *
 * The package is imported on demand: our build puts all the code of src into the start bundle, so a static import here
 * would load the package on every start of the shell.
 */
import stylesUrl from "altcha/altcha.css?url";
import type { Callbacks, CaptchaChallenge } from "./providers";

const CHALLENGE_URL = "/api/captcha/altcha/challenge";

function addStyles() {
  if (document.querySelector(`link[href="${stylesUrl}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = stylesUrl;
  document.head.append(link);
}

async function loadPackage() {
  addStyles();
  await import("altcha/external"); // creates $altcha, which the texts need
  const [{ default: Pbkdf2Worker }] = await Promise.all([
    import("altcha/workers/pbkdf2?worker"),
    import("altcha/i18n/all"),
  ]);
  // the algorithm of the tasks our platform issues
  globalThis.$altcha.algorithms.set("PBKDF2/SHA-256", () => new Pbkdf2Worker());
}

export async function renderAltcha(
  container: HTMLElement,
  challenge: CaptchaChallenge,
  language: string,
  dark: boolean,
  callbacks: Callbacks,
) {
  if (!globalThis.isSecureContext) {
    throw new Error("ALTCHA needs HTTPS: the browser gives no crypto.subtle to a page opened over HTTP");
  }

  await loadPackage();

  const query = new URLSearchParams({ operation: challenge.action ?? "", siteKey: challenge.siteKey });
  const widget = document.createElement("altcha-widget");
  widget.setAttribute("auto", "onload");
  // the browser runs WebCrypto in one queue: by default the widget starts a worker per core, which is slower than two
  widget.setAttribute("workers", "2");
  widget.setAttribute("challenge", `${CHALLENGE_URL}?${query.toString()}`);
  // the widget has Norwegian under its newer code
  widget.setAttribute("language", language === "no" ? "nb" : language);
  widget.setAttribute("configuration", JSON.stringify({ humanInteractionSignature: false }));
  // the widget's colors follow the color scheme of its element
  widget.style.colorScheme = dark ? "dark" : "light";

  widget.addEventListener("verified", (event) => {
    callbacks.onToken((event as CustomEvent<{ payload: string }>).detail.payload);
  });
  widget.addEventListener("statechange", (event) => {
    if ((event as CustomEvent<{ state: string }>).detail.state === "error") callbacks.onError();
  });
  widget.addEventListener("expired", callbacks.onExpired);

  container.append(widget);
  return () => widget.remove();
}
