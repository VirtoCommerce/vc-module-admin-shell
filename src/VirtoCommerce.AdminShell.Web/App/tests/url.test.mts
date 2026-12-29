// The OAuth authorization request a finished sign-in goes back to (src/utils/url.ts).
// Runs on Node's own test runner, which strips the TypeScript types itself: node --test tests/
import assert from "node:assert/strict";
import { test } from "node:test";
import { getSafeAuthorizationReturnUrl } from "../src/utils/url.ts";

const origin = "https://platform.example";
const at = (returnUrl?: string) => ({
  origin,
  search: returnUrl === undefined ? "" : `?ReturnUrl=${encodeURIComponent(returnUrl)}`,
});

test("the platform's authorization request goes on after the sign-in", () => {
  const request = "/connect/authorize?response_type=code&client_id=mcp-client&state=opaque";
  assert.equal(getSafeAuthorizationReturnUrl(at(request)), request);
});

test("an absolute address of the same platform goes on as a local one", () => {
  assert.equal(
    getSafeAuthorizationReturnUrl(at(`${origin}/connect/authorize?client_id=x`)),
    "/connect/authorize?client_id=x",
  );
});

for (const returnUrl of [
  undefined,
  "",
  "/api/platform/security/users",
  "https://other.example/connect/authorize",
  "//other.example/connect/authorize",
  "/connect/authorize#unexpected",
  "/connect/authorize/../../api/platform/security/users",
]) {
  test(`any other return address is not an authorization request: ${returnUrl}`, () => {
    assert.equal(getSafeAuthorizationReturnUrl(at(returnUrl)), undefined);
  });
}
