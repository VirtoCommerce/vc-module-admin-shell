// Who may assign which role and whose account may be managed (src/modules/platform/composables/roleAssignment.ts): the
// same rules the platform checks. Node's test runner: node --test tests/
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  allowAllRoles,
  canManageAccount,
  isAtLeastAsWide,
  permissionsNotHeld,
  roleAssignmentPolicy,
  type AccountManager,
  type PermissionGrant,
} from "../src/modules/platform/composables/roleAssignment.ts";

const updateRole = (roles: string[] = [], accountTypes: string[] = []): PermissionGrant => ({
  name: "platform:security:update:role",
  assignedScopes: [
    ...roles.map((scope) => ({ type: "RoleScope", scope })),
    ...accountTypes.map((scope) => ({ type: "AccountTypeScope", scope })),
  ],
});
const permission = (name: string): PermissionGrant => ({ name, assignedScopes: [] });
const role = (name: string, ...permissions: PermissionGrant[]) => ({ name, permissions });

const support = (permissions = [updateRole(["Order desk", "Catalog browser"], ["Customer"])]): AccountManager => ({
  isAdministrator: false,
  userName: "lena.fischer",
  canManageAdministrators: false,
  canAssignRole: roleAssignmentPolicy(permissions),
});

test("a scoped permission allows its roles for its account types only, in any case", () => {
  const policy = roleAssignmentPolicy([updateRole(["Order desk"], ["Customer"])]);
  assert.equal(policy({ name: "order DESK" }, ["Customer"]), true);
  assert.equal(policy({ name: "Order desk" }, ["Manager"]), false);
  assert.equal(policy({ name: "Price manager" }, ["Customer"]), false);
  assert.equal(policy({ name: "Order desk" }, [undefined]), true, "no account type counts as Customer");
});

test("scopes of different roles of the signed-in user are not combined", () => {
  const policy = roleAssignmentPolicy([updateRole(["Order desk"], ["Customer"]), updateRole(["Store admin"], ["Manager"])]);
  assert.equal(policy({ name: "Store admin" }, ["Customer"]), false);
  assert.equal(policy({ name: "Store admin" }, ["Manager"]), true);
});

test("without the permission nothing is allowed; without scopes everything", () => {
  assert.equal(roleAssignmentPolicy([])({ name: "Order desk" }, ["Customer"]), false);
  assert.equal(roleAssignmentPolicy([permission("platform:security:update")])({ name: "Order desk" }, ["Customer"]), false);
  assert.equal(roleAssignmentPolicy([updateRole()])({ name: "Anything" }, ["Manager"]), true);
});

// QA: a support user with unscoped update:role gave itself a role with update:administrator
test("a role with a user management permission the signed-in user lacks may not be assigned", () => {
  const policy = roleAssignmentPolicy([updateRole(), permission("platform:security:update")]);
  assert.equal(policy(role("Admin keeper", permission("platform:security:update:administrator")), ["Customer"]), false);
  assert.equal(policy(role("Helpdesk", permission("platform:security:update"), permission("order:read")), ["Customer"]), true);
  assert.equal(policy({ name: "Unknown permissions" }, ["Customer"]), true, "a role without its permissions is left to the platform");
});

test("a role with a wider platform:security:update:role may not be assigned", () => {
  const mine = updateRole(["Support", "Operator"], ["Customer"]);
  const policy = roleAssignmentPolicy([mine]);
  assert.equal(policy(role("Support", updateRole()), ["Customer"]), false);
  assert.equal(policy(role("Support", updateRole(["operator"], ["Customer"])), ["Customer"]), true);
  assert.equal(policy(role("Support", updateRole([], ["Customer"])), ["Customer"]), false, "limited by another scope type only");
});

test("isAtLeastAsWide and permissionsNotHeld", () => {
  assert.equal(isAtLeastAsWide(updateRole(), updateRole(["A"])), true);
  assert.equal(isAtLeastAsWide(updateRole(["A"]), updateRole()), false);
  assert.equal(isAtLeastAsWide(updateRole(["A", "B"]), updateRole(["b"])), true);
  assert.deepEqual(
    permissionsNotHeld([permission("platform:security:update")], role("R", permission("platform:security:update"), permission("platform:security:roles:update"), permission("platform:security:roles:update"))),
    ["platform:security:roles:update"],
  );
});

test("an account whose roles are all in scope may be managed", () => {
  assert.equal(
    canManageAccount(support(), { userName: "anna.becker", userType: "Customer", roles: [{ name: "Order desk" }] }),
    true,
  );
  assert.equal(canManageAccount(support(), { userName: "new.customer", userType: "Customer", roles: [] }), true);
});

test("an account holding a role out of scope may not be managed: no takeover of a stronger account", () => {
  assert.equal(
    canManageAccount(support(), {
      userName: "anna.becker",
      userType: "Customer",
      roles: [{ name: "Order desk" }, { name: "Price manager" }],
    }),
    false,
  );
});

test("an account with a role whose user management permissions the signed-in user lacks may not be managed", () => {
  const manager = support([updateRole(), permission("platform:security:update")]);
  assert.equal(
    canManageAccount(manager, { userName: "b", userType: "Customer", roles: [role("Role editor", permission("platform:security:roles:update"))] }),
    false,
  );
});

test("an account of another account type may not be managed", () => {
  assert.equal(
    canManageAccount(support(), { userName: "tom.keller", userType: "Manager", roles: [{ name: "Order desk" }] }),
    false,
  );
});

test("a user without the role permission may manage only accounts without roles", () => {
  const legacy = support([]);
  assert.equal(canManageAccount(legacy, { userName: "a", userType: "Customer", roles: [] }), true);
  assert.equal(canManageAccount(legacy, { userName: "b", userType: "Customer", roles: [{ name: "Order desk" }] }), false);
});

test("an administrator account needs platform:security:update:administrator", () => {
  const admin = { userName: "alex.morgan", isAdministrator: true, userType: "Administrator", roles: [] };
  assert.equal(canManageAccount(support(), admin), false);
  assert.equal(canManageAccount({ ...support(), canManageAdministrators: true }, admin), true);
});

test("the own account and an administrator signed in are never limited", () => {
  assert.equal(
    canManageAccount(support(), { userName: "LENA.FISCHER", userType: "Manager", roles: [{ name: "Customer care" }] }),
    true,
  );
  const administrator: AccountManager = {
    isAdministrator: true,
    canManageAdministrators: true,
    canAssignRole: allowAllRoles,
  };
  assert.equal(canManageAccount(administrator, { userName: "x", isAdministrator: true, roles: [{ name: "Anything" }] }), true);
});
