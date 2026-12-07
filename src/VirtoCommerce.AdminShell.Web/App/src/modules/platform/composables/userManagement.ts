// What the signed-in user may do with a user's account and roles: the platform's answer
// (GET api/platform/security/usermanagementoptions), the same rules it checks on save. No framework imports, so the helpers
// are unit-tested in tests/userManagement.test.mts.

export interface UserManagementOptions {
  canManage?: boolean;
  managementDenialReasons?: string[];
  /** null: unknown (the options could not be read), every role is offered and the platform still checks */
  assignableRoleNames?: string[] | null;
}

/** The options when the platform could not be asked: everything is offered, the platform refuses what is not allowed. */
export const allowAll: UserManagementOptions = { canManage: true, managementDenialReasons: [], assignableRoleNames: null };

/** Whether the role (by name, in any case) may be assigned or removed. */
export function isAssignable(options: UserManagementOptions, roleName?: string | null): boolean {
  if (!options.assignableRoleNames) return true;
  const name = (roleName ?? "").toLowerCase();
  return options.assignableRoleNames.some((x) => (x ?? "").toLowerCase() === name);
}

/** Whether the error is the platform's refusal (403), directly or as the cause of a displayed error. */
export function isRefusal(error: unknown): boolean {
  const status = (value: unknown) => (value as { status?: number } | null | undefined)?.status;
  return status(error) === 403 || status((error as { originalError?: unknown } | null)?.originalError) === 403;
}
