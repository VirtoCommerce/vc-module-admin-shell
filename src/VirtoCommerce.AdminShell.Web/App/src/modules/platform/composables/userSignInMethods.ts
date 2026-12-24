/**
 * The sign-in methods of one account as a security officer manages them (VCST-7360): GET/PUT
 * api/platform/security/users/{id}/sign-in-methods, DELETE .../{name}/keys/{keyId}, POST .../password/send-link and
 * .../password/temporary. A failed request throws an error with the response body and status, so securityCall shows
 * the platform's reasons (a 403 lists what the permission does not allow).
 */
export interface UserSignInKey {
  id?: string;
  name?: string;
  createdDate?: string;
  modifiedDate?: string;
  state?: string;
}

export interface UserSignInMethod {
  kind?: string;
  name: string;
  displayName?: string;
  logoUrl?: string;
  priority?: number;
  isActive: boolean;
  // the account has a setting of its own for the method; otherwise the method follows the account type defaults
  isCustom?: boolean;
  isActiveByDefault?: boolean;
  canCreateKey?: boolean;
  canRenameKey?: boolean;
  canDeleteKey?: boolean;
  keys?: UserSignInKey[];
}

export interface UserSignInMethods {
  userId: string;
  userName?: string;
  accountType?: string;
  methods: UserSignInMethod[];
  canUpdateMethods: boolean;
  canUpdateKeys: boolean;
  canSetPassword: boolean;
  hasEmail: boolean;
}

export interface SecurityResult {
  succeeded?: boolean;
  errors?: string[];
}

class RequestError extends Error {
  constructor(
    public status: number,
    public response: string,
  ) {
    super(response ? `${status}: ${response}` : String(status));
  }
}

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: { Accept: "application/json", ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new RequestError(response.status, text);
  return (text ? JSON.parse(text) : undefined) as T;
}

const base = (userId: string) => `/api/platform/security/users/${encodeURIComponent(userId)}`;

export const getUserSignInMethods = (userId: string) =>
  call<UserSignInMethods>("GET", `${base(userId)}/sign-in-methods`);

// isActive null returns the method to the account type defaults
export const updateUserSignInMethods = (userId: string, states: { name: string; isActive: boolean | null }[]) =>
  call<UserSignInMethods>("PUT", `${base(userId)}/sign-in-methods`, states);

export const removeUserSignInKey = (userId: string, methodName: string, keyId: string) =>
  call<void>(
    "DELETE",
    `${base(userId)}/sign-in-methods/${encodeURIComponent(methodName)}/keys/${encodeURIComponent(keyId)}`,
  );

export const sendSetPasswordLink = (userId: string) =>
  call<SecurityResult>("POST", `${base(userId)}/password/send-link`, {});

// the user always changes a temporary password at the next sign-in
export const setTemporaryPassword = (userId: string, newPassword: string) =>
  call<SecurityResult>("POST", `${base(userId)}/password/temporary`, { newPassword });

/** Whether the Password method is enabled for the account; true when the methods cannot be read. */
export async function isPasswordActive(userId: string): Promise<boolean> {
  try {
    const result = await getUserSignInMethods(userId);
    return result.methods.some((m) => m.kind === "Password" && m.isActive);
  } catch {
    return true;
  }
}
