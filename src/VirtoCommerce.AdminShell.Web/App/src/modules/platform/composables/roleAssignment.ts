// Who may assign which role, and whose account may be managed: the same rules the platform checks
// (IUserAccessChangeAuthorizer). No framework imports, so the rules are unit-tested in tests/roleAssignment.test.mts.

/** Whether the signed-in user may assign or remove a role for users of the given account types. */
export type RoleAssignmentPolicy = (roleName: string | undefined, accountTypes: (string | undefined)[]) => boolean;

/** A grant of platform:security:update:role with its scopes, as a role's permission carries it. */
export interface RoleAssignmentGrant {
  assignedScopes?: { type?: string; scope?: string }[] | null;
}

/** Every role, for every account type: an administrator, or details that could not be read (the platform still checks). */
export const allowAllRoles: RoleAssignmentPolicy = () => true;

/**
 * The policy of these grants: RoleScope - only these roles (by name), AccountTypeScope - only for users of these account
 * types. A role is allowed when one grant allows it for every account type involved; no account type counts as Customer.
 * No grant allows nothing.
 */
export function roleAssignmentPolicy(grants: RoleAssignmentGrant[]): RoleAssignmentPolicy {
  const values = (grant: RoleAssignmentGrant, type: string) =>
    (grant.assignedScopes ?? [])
      .filter((s) => s.type?.toLowerCase() === type.toLowerCase())
      .map((s) => (s.scope ?? "").toLowerCase());

  return (roleName, accountTypes) => {
    const role = (roleName ?? "").toLowerCase();
    const types = accountTypes.filter((x): x is string => !!x).map((x) => x.toLowerCase());
    const required = types.length ? types : ["customer"];
    return grants.some((grant) => {
      const roles = values(grant, "RoleScope");
      const accountTypeScopes = values(grant, "AccountTypeScope");
      return (
        (!roles.length || roles.includes(role)) &&
        (!accountTypeScopes.length || required.every((t) => accountTypeScopes.includes(t)))
      );
    });
  };
}

/** The account to manage, as it is stored. */
export interface ManagedAccount {
  userName?: string;
  isAdministrator?: boolean;
  userType?: string;
  roleNames: (string | undefined)[];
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
  if (manager.userName && account.userName?.toLowerCase() === manager.userName.toLowerCase()) return true;
  if (account.isAdministrator) return manager.canManageAdministrators;
  return account.roleNames
    .filter((x): x is string => !!x)
    .every((role) => manager.canAssignRole(role, [account.userType]));
}
