// Who may assign which role and whose account may be managed (src/modules/platform/composables/roleAssignment.ts): the
// same rules the platform checks. Node's test runner: node --test tests/
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  allowAllRoles,
  canManageAccount,
  roleAssignmentPolicy,
  type AccountManager,
} from "../src/modules/platform/composables/roleAssignment.ts";

const grant = (roles: string[], accountTypes: string[] = []) => ({
  assignedScopes: [
    ...roles.map((scope) => ({ type: "RoleScope", scope })),
    ...accountTypes.map((scope) => ({ type: "AccountTypeScope", scope })),
  ],
});

const support = (grants = [grant(["Order desk", "Catalog browser"], ["Customer"])]): AccountManager => ({
  isAdministrator: false,
  userName: "lena.fischer",
  canManageAdministrators: false,
  canAssignRole: roleAssignmentPolicy(grants),
});

test("a scoped grant allows its roles for its account types only, in any case", () => {
  const policy = roleAssignmentPolicy([grant(["Order desk"], ["Customer"])]);
  assert.equal(policy("order DESK", ["Customer"]), true);
  assert.equal(policy("Order desk", ["Manager"]), false);
  assert.equal(policy("Price manager", ["Customer"]), false);
  assert.equal(policy("Order desk", [undefined]), true, "no account type counts as Customer");
});

test("scopes of different grants are not combined", () => {
  const policy = roleAssignmentPolicy([grant(["Order desk"], ["Customer"]), grant(["Store admin"], ["Manager"])]);
  assert.equal(policy("Store admin", ["Customer"]), false);
  assert.equal(policy("Store admin", ["Manager"]), true);
});

test("no grant allows nothing; an unscoped grant allows everything", () => {
  assert.equal(roleAssignmentPolicy([])("Order desk", ["Customer"]), false);
  assert.equal(roleAssignmentPolicy([{ assignedScopes: [] }])("Anything", ["Manager"]), true);
});

test("an account whose roles are all in scope may be managed", () => {
  assert.equal(
    canManageAccount(support(), { userName: "anna.becker", userType: "Customer", roleNames: ["Order desk"] }),
    true,
  );
  assert.equal(canManageAccount(support(), { userName: "new.customer", userType: "Customer", roleNames: [] }), true);
});

test("an account holding a role out of scope may not be managed: no takeover of a stronger account", () => {
  assert.equal(
    canManageAccount(support(), {
      userName: "anna.becker",
      userType: "Customer",
      roleNames: ["Order desk", "Price manager"],
    }),
    false,
  );
});

test("an account of another account type may not be managed", () => {
  assert.equal(
    canManageAccount(support(), { userName: "tom.keller", userType: "Manager", roleNames: ["Order desk"] }),
    false,
  );
});

test("a user without the role permission may manage only accounts without roles", () => {
  const legacy = support([]);
  assert.equal(canManageAccount(legacy, { userName: "a", userType: "Customer", roleNames: [] }), true);
  assert.equal(canManageAccount(legacy, { userName: "b", userType: "Customer", roleNames: ["Order desk"] }), false);
});

test("an administrator account needs platform:security:update:administrator", () => {
  const admin = { userName: "alex.morgan", isAdministrator: true, userType: "Administrator", roleNames: [] };
  assert.equal(canManageAccount(support(), admin), false);
  assert.equal(canManageAccount({ ...support(), canManageAdministrators: true }, admin), true);
});

test("the own account and an administrator signed in are never limited", () => {
  assert.equal(
    canManageAccount(support(), { userName: "LENA.FISCHER", userType: "Manager", roleNames: ["Customer care"] }),
    true,
  );
  const administrator: AccountManager = {
    isAdministrator: true,
    canManageAdministrators: true,
    canAssignRole: allowAllRoles,
  };
  assert.equal(
    canManageAccount(administrator, { userName: "x", isAdministrator: true, roleNames: ["Anything"] }),
    true,
  );
});
