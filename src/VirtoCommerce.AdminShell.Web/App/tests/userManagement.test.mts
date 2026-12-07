// The platform's user management options as the user form reads them (src/modules/platform/composables/userManagement.ts).
// Node's test runner: node --test tests/
import assert from "node:assert/strict";
import { test } from "node:test";
import { allowAll, isAssignable, isRefusal } from "../src/modules/platform/composables/userManagement.ts";

test("only the roles the platform lists are assignable, in any case", () => {
  const options = { canManage: true, assignableRoleNames: ["Order desk"] };
  assert.equal(isAssignable(options, "order DESK"), true);
  assert.equal(isAssignable(options, "Price manager"), false);
  assert.equal(isAssignable({ assignableRoleNames: [] }, "Order desk"), false);
});

test("without the platform's answer every role is offered", () => {
  assert.equal(isAssignable(allowAll, "Anything"), true);
  assert.equal(isAssignable({}, "Anything"), true);
});

test("a refusal is a 403, also as the cause of a displayed error", () => {
  assert.equal(isRefusal({ status: 403 }), true);
  assert.equal(isRefusal({ message: "Refused", originalError: { status: 403 } }), true);
  assert.equal(isRefusal({ status: 400 }), false, "a validation error keeps the edits");
  assert.equal(isRefusal(new TypeError("Failed to fetch")), false, "a network error keeps the edits");
  assert.equal(isRefusal(undefined), false);
});
