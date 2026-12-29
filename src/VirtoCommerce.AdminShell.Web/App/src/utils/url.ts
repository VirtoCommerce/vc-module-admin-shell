/**
 * A URL from a module manifest or the platform, usable from the shell's pages (they live under /apps/admin-shell/): a
 * site-relative one ("Modules/$(VirtoCommerce.News)/Content/logo.svg") gets its leading "/"; an absolute one (a path,
 * //host, or a scheme such as https: or data:) stays as it is. No URL is undefined.
 */
export function rootedUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  return /^([a-z][a-z\d+.-]*:|\/)/i.test(url) ? url : `/${url}`;
}

/**
 * The OAuth authorization request in ?ReturnUrl=, where the platform sends the browser to sign in for an agent or
 * another OAuth client: only the platform's own /connect/authorize (same origin, no fragment), as the AngularJS
 * admin's urlHelper.getSafeAuthorizationReturnUrl. Anything else is undefined.
 */
export function getSafeAuthorizationReturnUrl(
  location: Pick<Location, "origin" | "search"> = window.location,
): string | undefined {
  const returnUrl = new URLSearchParams(location.search).get("ReturnUrl");
  if (!returnUrl) return undefined;
  try {
    const url = new URL(returnUrl, location.origin);
    if (url.origin === location.origin && url.pathname === "/connect/authorize" && !url.hash) {
      return url.pathname + url.search;
    }
  } catch {
    // not a URL
  }
  return undefined;
}
