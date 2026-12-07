// Who may assign which role, and whose account may be managed: the rules the platform checks
// (IUserSecurityChangeAuthorizer, IUserAccountManagementAuthorizer). No framework imports, so the rules are unit-tested
// in tests/roleAssignment.test.mts.

/** A permission as a role gives it, with its scopes. */
export interface PermissionGrant {
  name?: string | null;
  assignedScopes?: { type?: string | null; scope?: string | null }[] | null;
}

/** A role by name, with its permissions when they are known. */
export interface RoleLike {
  name?: string | null;
  permissions?: PermissionGrant[] | null;
}

/** Whether the signed-in user may assign or remove the role for users of the given account types. */
export type RoleAssignmentPolicy = (role: RoleLike, accountTypes: (string | null | undefined)[]) => boolean;

/** Every role, for every account type: an administrator, or details that could not be read (the platform still checks). */
export const allowAllRoles: RoleAssignmentPolicy = () => true;

export const ROLE_ASSIGNMENT_PERMISSION = "platform:security:update:role";

/**
 * The permissions that let a user manage users and roles. A role that has one of them may be assigned, removed or taken
 * over only by a user that has it at least as widely.
 */
export const USER_MANAGEMENT_PERMISSIONS = [
  "platform:security:create",
  "platform:security:update",
  "platform:security:delete",
  ROLE_ASSIGNMENT_PERMISSION,
  "platform:security:update:accounttype",
  "platform:security:update:administrator",
  "platform:security:roles:create",
  "platform:security:roles:update",
  "platform:security:roles:delete",
  "platform:security:generateToken",
  "platform:security:revokeToken",
  "platform:security:loginOnBehalf",
];

const lower = (value?: string | null) => (value ?? "").toLowerCase();

function scopeValues(permission: PermissionGrant, type: string) {
  return (permission.assignedScopes ?? []).filter((s) => lower(s.type) === lower(type)).map((s) => lower(s.scope));
}

/**
 * Whether the permission allows everything the other one allows: every scope type that limits it also limits the other
 * one, to some of the same values.
 */
export function isAtLeastAsWide(permission: PermissionGrant, other: PermissionGrant): boolean {
  const types = [...new Set((permission.assignedScopes ?? []).map((s) => lower(s.type)))];
  return types.every((type) => {
    const values = scopeValues(permission, type);
    const otherValues = scopeValues(other, type);
    return otherValues.length > 0 && otherValues.every((value) => values.includes(value));
  });
}

/**
 * The user management permissions of the role that are not among the signed-in user's permissions at least as widely;
 * none when the role came without its permissions.
 */
export function permissionsNotHeld(permissions: PermissionGrant[], role: RoleLike): string[] {
  const missing = (role.permissions ?? [])
    .filter((p) => USER_MANAGEMENT_PERMISSIONS.includes(p.name ?? ""))
    .filter((rolePermission) => !permissions.some((p) => p.name === rolePermission.name && isAtLeastAsWide(p, rolePermission)))
    .map((p) => p.name!);
  return [...new Set(missing)];
}

/**
 * The policy of the signed-in user's permissions (of all its roles). platform:security:update:role in one role allows a
 * role: RoleScope limits the roles (by name), AccountTypeScope the account types (no account type counts as Customer);
 * the scopes of different roles are not combined. The role's user management permissions are also needed at least as
 * widely. Without platform:security:update:role nothing is allowed.
 */
export function roleAssignmentPolicy(permissions: PermissionGrant[]): RoleAssignmentPolicy {
  const updateRolePermissions = permissions.filter((p) => p.name === ROLE_ASSIGNMENT_PERMISSION);

  return (role, accountTypes) => {
    const name = lower(role.name);
    const types = accountTypes.filter((x): x is string => !!x).map(lower);
    const allowed = updateRolePermissions.some((permission) => {
      const roles = scopeValues(permission, "RoleScope");
      const accountTypeScopes = scopeValues(permission, "AccountTypeScope");
      return (
        (!roles.length || roles.includes(name)) &&
        (!accountTypeScopes.length || (types.length ? types : ["customer"]).every((t) => accountTypeScopes.includes(t)))
      );
    });
    return allowed && permissionsNotHeld(permissions, role).length === 0;
  };
}

/** The account to manage, as it is stored. */
export interface ManagedAccount {
  userName?: string;
  isAdministrator?: boolean;
  userType?: string;
  roles: RoleLike[];
}

/** The signed-in user. */
export interface AccountManager {
  isAdministrator: boolean;
  userName?: string;
  /** platform:security:update:administrator */
  canManageAdministrators: boolean;
  canAssignRole: RoleAssignmentPolicy;
}

/**
 * Whether the signed-in user may manage another user's account (save it, set its password, lock, unlock, delete): an
 * administrator account only with platform:security:update:administrator, any other only when every role it has could
 * be assigned to it. The own account always: taking it over gives nothing new.
 */
export function canManageAccount(manager: AccountManager, account: ManagedAccount): boolean {
  if (manager.isAdministrator) return true;
  if (manager.userName && lower(account.userName) === lower(manager.userName)) return true;
  if (account.isAdministrator) return manager.canManageAdministrators;
  return account.roles.filter((role) => !!role.name).every((role) => manager.canAssignRole(role, [account.userType]));
}
