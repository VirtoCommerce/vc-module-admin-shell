import { ref, type Ref } from "vue";
import {
  DisplayableError,
  SecurityClient,
  i18n,
  useApiClient,
  useLatestRequest,
  type Permission,
  type Role,
} from "@vc-shell/framework";
import { api, currentLocale, platformTranslations } from "../api";
import { allowAll, type UserManagementOptions } from "./userManagement";

export type { UserManagementOptions } from "./userManagement";

export interface Option {
  id: string;
  title: string;
}

/** Throws the identity errors of a SecurityResult / IdentityResult that didn't succeed. */
export function ensureSucceeded(result?: { succeeded?: boolean; errors?: (string | { description?: string })[] }) {
  if (result && result.succeeded === false) {
    throw new Error(
      (result.errors ?? []).map((e) => (typeof e === "string" ? e : e.description)).join("\n") || "Failed",
    );
  }
}

/**
 * Awaits a security API call and, when it fails with a body that lists errors (the platform's SecurityResult or
 * IdentityResult of any failed response: a 403 refusal, a 400 for a reserved role name), throws those reasons instead of
 * the client's generic error; a 403 without reasons says that a permission is missing. The error carries the reasons as
 * its details, so the blade banner shows them and not a stack trace. Any other failure is rethrown as it is.
 */
export async function securityCall<T>(request: Promise<T>): Promise<T> {
  try {
    return await request;
  } catch (error) {
    throw refusalOf(error) ?? error;
  }
}

function refusalOf(error: unknown): Error | undefined {
  const { response, status } = (error ?? {}) as { response?: unknown; status?: number };
  let reasons: string[] = [];
  if (typeof response === "string" && response) {
    try {
      const body = JSON.parse(response) as { errors?: (string | { description?: string })[] };
      reasons = (body?.errors ?? []).map((e) => (typeof e === "string" ? e : e?.description)).filter((x): x is string => !!x);
    } catch {
      // not JSON: no reasons
    }
  }
  if (!reasons.length && status === 403) reasons = [i18n.global.t("PLATFORM.SECURITY.NO_PERMISSION")];
  if (!reasons.length) return undefined;
  const message = reasons.join("\n");
  return new DisplayableError(message, message, error);
}

/** The password policy check legacy runs while typing (validateuserpassword); a newer check wins over a slower older one. */
export function usePasswordCheck(userName: () => string | undefined, password: Ref<string>) {
  const { getApiClient } = useApiClient(SecurityClient);
  const latest = useLatestRequest();
  const errors = ref<string>();

  async function check() {
    if (!password.value) {
      latest.invalidate();
      errors.value = undefined;
      return;
    }
    const client = await getApiClient();
    const result = await latest.latest(
      client.validateUserPassword({ userName: userName(), newPassword: password.value }),
    );
    if (result) errors.value = result.succeeded ? undefined : (result.errors ?? []).map((e) => e.description).join(" ");
  }

  return { errors, check };
}

export type CatalogPermission = Permission & { description: string };

const permissionCatalogs = new Map<string, Promise<CatalogPermission[]>>();

/**
 * The registered permissions with their descriptions in the UI's language (platform translations); they change only with a
 * restart, so loaded once per language.
 */
export function registeredPermissions(client: SecurityClient, locale = currentLocale()): Promise<CatalogPermission[]> {
  let catalog = permissionCatalogs.get(locale);
  if (!catalog) {
    catalog = Promise.all([client.getAllRegisteredPermissions(), platformTranslations(locale)]).then(
      ([all, translations]) => {
        const descriptions = (translations.permissions ?? {}) as Record<string, string>;
        return (all ?? []).map((p) => ({ ...p, description: descriptions[p.name!] ?? "" }));
      },
    );
    permissionCatalogs.set(locale, catalog);
    catalog.catch(() => permissionCatalogs.delete(locale));
  }
  return catalog;
}

/**
 * Whether the signed-in user may manage the account of a user and which roles it may assign: the platform's answer
 * (GET api/platform/security/usermanagementoptions). userId: none for a new user; accountType: the type the form gives the
 * user, none to keep the stored one. Without the answer everything is offered: the platform still checks on save.
 */
export function loadUserManagementOptions(userId?: string, accountType?: string | null): Promise<UserManagementOptions> {
  const query = new URLSearchParams();
  if (userId) query.set("userId", userId);
  if (accountType) query.set("accountType", accountType);
  return api<UserManagementOptions>("GET", `/api/platform/security/usermanagementoptions?${query}`).catch(() => allowAll);
}

/** GET api/platform/security/accountoptions (platform:security:read). */
interface UserAccountOptions {
  accountTypes?: { key: string; value?: string }[];
  defaultAccountType?: string;
  creatableAccountTypes?: string[];
  accountStatuses?: { key: string; value?: string }[];
  defaultAccountStatus?: string;
}

const toKeyOptions = (values?: { key: string; value?: string }[]): Option[] =>
  (values ?? []).map((x) => ({ id: x.key, title: x.value || x.key }));

/**
 * Account types, statuses and roles for the user list filters and the user form. The account options come from the
 * security API, which needs only platform:security:read (settings need the settings permissions): the names in the UI's
 * language, the defaults and the account types the signed-in user may create users of.
 */
export function useSecurityLookups() {
  const { getApiClient: security } = useApiClient(SecurityClient);

  const accountTypes = ref<Option[]>([]);
  const creatableAccountTypes = ref<Option[]>([]);
  const accountStatuses = ref<Option[]>([]);
  const defaultAccountType = ref<string>();
  const defaultAccountStatus = ref<string>();
  const roles = ref<Role[]>([]);

  async function load() {
    const securityClient = await security();
    const [options, roleResult] = await Promise.all([
      api<UserAccountOptions>(
        "GET",
        `/api/platform/security/accountoptions?languageCode=${encodeURIComponent(currentLocale())}`,
      ).catch(() => ({}) as UserAccountOptions),
      // legacy asks for takeCount (ignored, so it only ever shows 20 roles); take is the real field
      securityClient.searchRoles({ take: 1000, sort: "name:asc" }),
    ]);
    accountTypes.value = toKeyOptions(options.accountTypes);
    creatableAccountTypes.value = accountTypes.value.filter((x) => (options.creatableAccountTypes ?? []).includes(x.id));
    accountStatuses.value = toKeyOptions(options.accountStatuses);
    defaultAccountType.value = options.defaultAccountType;
    defaultAccountStatus.value = options.defaultAccountStatus;
    roles.value = roleResult.results ?? [];
  }

  return { accountTypes, creatableAccountTypes, accountStatuses, defaultAccountType, defaultAccountStatus, roles, load };
}

// ---- sign-in log (not in the framework's platform client) ----

export interface UserSignInLog {
  id: string;
  createdDate: string;
  userName?: string;
  userId?: string;
  succeeded: boolean;
  failureReason?: string;
  signInType?: string;
  provider?: string;
  operatorUserId?: string;
  operatorUserName?: string;
  ipAddress?: string;
  host?: string;
  userAgent?: string;
  clientId?: string;
  sessionId?: string;
  storeId?: string;
  storeName?: string;
  memberId?: string;
  organizationId?: string;
  organizationName?: string;
}

export interface SignInLogCriteria {
  keyword?: string;
  userId?: string;
  succeeded?: boolean;
  signInTypes?: string[];
  failureReasons?: string[];
  ipAddress?: string;
  storeId?: string;
  withoutStore?: boolean;
  startDate?: string;
  endDate?: string;
  sort?: string;
  skip?: number;
  take?: number;
}

export interface KeyCount {
  key: string;
  count: number;
}

export interface SignInLogStats {
  recordingEnabled: boolean;
  totalCount: number;
  failedCount: number;
  distinctUserCount: number;
  impersonationCount: number;
  previousTotalCount?: number | null;
  previousFailedCount?: number | null;
  previousDistinctUserCount?: number | null;
  previousImpersonationCount?: number | null;
  topFailedIpAddresses: KeyCount[];
  topFailedUserNames: KeyCount[];
  failureReasonBreakdown: KeyCount[];
  signInsByOrganization: KeyCount[];
  signInsByStore: KeyCount[];
}

export const signInLogApi = {
  search: (criteria: SignInLogCriteria) =>
    api<{ totalCount: number; results: UserSignInLog[] }>(
      "POST",
      "/api/platform/security/sign-in-log/search",
      criteria,
    ),
  stats: (criteria: SignInLogCriteria) =>
    api<SignInLogStats>("POST", "/api/platform/security/sign-in-log/stats", criteria),
};
