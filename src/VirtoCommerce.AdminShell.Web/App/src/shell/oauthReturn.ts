/**
 * The OAuth authorization request that sent the browser to sign in. The platform answers an unauthenticated
 * /connect/authorize (an MCP agent's sign-in, for example) by sending the browser to the admin's login page with the
 * request in ?ReturnUrl=, and expects the sign-in to go back there. Only a request to the platform's own authorize
 * endpoint is returned: same origin, /connect/authorize, no fragment, the same rule as the AngularJS admin.
 */
export function oauthReturnUrl(location: Pick<Location, "origin" | "search">): string | undefined {
  const value = new URLSearchParams(location.search).get("ReturnUrl");
  if (!value) return undefined;

  let url: URL;
  try {
    url = new URL(value, location.origin);
  } catch {
    return undefined;
  }

  if (url.origin !== location.origin || url.pathname !== "/connect/authorize" || url.hash) return undefined;
  return url.pathname + url.search;
}
