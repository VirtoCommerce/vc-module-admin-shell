// A name param of a blade decodes the same whether it came from a list (raw) or from the address (URL-encoded).
// Node's test runner: node --test tests/
import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeBladeParam } from "../src/modules/platform/composables/bladeParam.ts";

test("a value from the address is decoded", () => {
  assert.equal(decodeBladeParam("T7205%20Support%20L2"), "T7205 Support L2");
  assert.equal(decodeBladeParam("anna%40example.com"), "anna@example.com");
  assert.equal(decodeBladeParam("platform%3Asecurity%3Aupdate%3Arole"), "platform:security:update:role");
});

test("a raw value from a list stays as it is", () => {
  assert.equal(decodeBladeParam("T7205 Support L2"), "T7205 Support L2");
  assert.equal(decodeBladeParam("VirtoCommerce.Platform.Security.AccountTypes"), "VirtoCommerce.Platform.Security.AccountTypes");
  assert.equal(decodeBladeParam("100% off"), "100% off", "a percent sign without an escape");
});

test("an invalid escape stays as it is; no value is undefined", () => {
  assert.equal(decodeBladeParam("broken%E0%A4%A"), "broken%E0%A4%A");
  assert.equal(decodeBladeParam(undefined), undefined);
  assert.equal(decodeBladeParam(null), undefined);
});
