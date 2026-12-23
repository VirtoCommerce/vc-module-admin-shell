<template>
  <VcBlade
    :title="title"
    :subtitle="isNew ? $t('PLATFORM.SECURITY.USER.NEW_SUBTITLE') : item.userType"
    :toolbar-items="toolbar"
    :loading="loading"
    :modified="form.isModified.value"
    width="60%"
  >
    <VcContainer>
      <VcForm class="platform-form">
        <!-- why the account may not be changed: the platform's reasons -->
        <VcBanner
          v-if="managementOptions.managementDenialReasons?.length"
          variant="warning"
          icon="lucide-lock"
        >
          {{ $t("PLATFORM.SECURITY.USER.NOT_MANAGEABLE") }} {{ managementOptions.managementDenialReasons.join(" ") }}
        </VcBanner>
        <VcRow class="tw-gap-4">
          <VcCol>
            <VcInput
              v-model="item.userName"
              :label="$t('PLATFORM.SECURITY.USERS.USER_NAME')"
              :disabled="!canEditProfile"
              required
              :error-message="item.userName ? undefined : $t('PLATFORM.COMMON.REQUIRED')"
            />
          </VcCol>
          <VcCol>
            <VcInput
              v-model="item.email"
              type="email"
              :label="$t('PLATFORM.SECURITY.USERS.EMAIL')"
              :disabled="!canEditProfile || !canChangeEmail"
            />
          </VcCol>
        </VcRow>
        <VcRow class="tw-gap-4">
          <VcCol>
            <VcSelect
              v-model="item.userType"
              :label="$t('PLATFORM.SECURITY.USERS.ACCOUNT_TYPE')"
              :options="accountTypeOptions"
              :clearable="false"
              :disabled="
                !isNew &&
                (!canManageTarget || !hasAccess('platform:security:update:accounttype') || administratorTypeLocked)
              "
            />
          </VcCol>
          <VcCol>
            <VcSelect
              v-model="item.status"
              :label="$t('PLATFORM.SECURITY.USERS.STATUS')"
              :options="withCurrent(lookups.accountStatuses.value, item.status)"
              :disabled="!canEditProfile"
            />
          </VcCol>
        </VcRow>
        <VcSelect
          v-model="roleIds"
          :label="$t('PLATFORM.SECURITY.USER.ROLES')"
          :options="roleOptions"
          :disabled="!canManageTarget || !hasAccess('platform:security:update:role')"
          option-value="id"
          option-label="name"
          multiple
          searchable
        />
        <VcRow class="tw-gap-4">
          <!-- full access: only administrators and users with platform:security:update:administrator may grant it; the
               others see an existing user's flag read-only, so they know whether the account is an administrator -->
          <VcCol v-if="canManageAdministrators || !isNew">
            <VcSwitch
              v-model="item.isAdministrator"
              :label="$t('PLATFORM.SECURITY.USER.ADMINISTRATOR')"
              :disabled="!canEditProfile || !canManageAdministrators"
              :label-tooltip="
                canManageAdministrators ? undefined : $t('PLATFORM.SECURITY.USER.ADMINISTRATOR_READONLY_HINT')
              "
            />
          </VcCol>
          <VcCol v-if="!isNew">
            <VcSwitch
              v-model="item.emailConfirmed"
              :label="$t('PLATFORM.SECURITY.USER.EMAIL_CONFIRMED')"
              :disabled="!hasAccess('platform:security:verifyEmail')"
            />
          </VcCol>
        </VcRow>

        <template v-if="isNew">
          <!-- a password only from a user who may manage sign-in methods; without one an employee or integration account
               signs in with SSO or an API key, and its Password method is turned off -->
          <VcSwitch
            v-if="canSetPassword"
            v-model="setPassword"
            :label="$t('PLATFORM.SECURITY.USER_SIGN_IN.SET_PASSWORD')"
          />
          <VcBanner
            v-if="!setPassword"
            variant="info"
            icon="lucide-shield-check"
          >
            {{
              isCustomerType
                ? $t("PLATFORM.SECURITY.USER_SIGN_IN.NO_PASSWORD_CUSTOMER")
                : $t("PLATFORM.SECURITY.USER_SIGN_IN.NO_PASSWORD_EMPLOYEE")
            }}
          </VcBanner>
          <VcRow
            v-if="setPassword"
            class="tw-gap-4"
          >
            <VcCol>
              <VcInput
                v-model="password"
                type="password"
                autocomplete="new-password"
                :label="$t('PLATFORM.SECURITY.USER.PASSWORD')"
                :error-message="passwordErrors"
                @update:model-value="checkPassword"
              />
            </VcCol>
            <VcCol>
              <VcInput
                v-model="passwordRepeat"
                type="password"
                autocomplete="new-password"
                :label="$t('PLATFORM.SECURITY.USER.PASSWORD_REPEAT')"
                :error-message="
                  passwordRepeat && passwordRepeat !== password
                    ? $t('PLATFORM.SECURITY.USER.PASSWORD_MISMATCH')
                    : undefined
                "
              />
            </VcCol>
          </VcRow>
        </template>

        <VcCard
          v-else
          :header="$t('PLATFORM.SECURITY.USER.ACCOUNT_INFO')"
        >
          <div class="platform-card-body">
            <VcRow class="tw-gap-4">
              <VcCol>
                <VcField
                  :label="$t('PLATFORM.SECURITY.USER.STATE')"
                  :model-value="locked ? $t('PLATFORM.SECURITY.USERS.LOCKED') : $t('PLATFORM.SECURITY.USER.ACTIVE')"
                />
              </VcCol>
              <VcCol>
                <VcField
                  :label="$t('PLATFORM.SECURITY.USERS.LAST_LOGIN')"
                  :model-value="realDate(item.lastLoginDate)"
                  type="date-ago"
                />
              </VcCol>
              <VcCol>
                <VcField
                  :label="$t('PLATFORM.SECURITY.USER.CREATED')"
                  :model-value="realDate(item.createdDate)"
                  type="date"
                />
              </VcCol>
            </VcRow>
            <VcRow class="tw-gap-4">
              <!-- not recorded for passwords set before the date was kept: an empty date would read as no password -->
              <VcCol v-if="item.lastPasswordChangedDate">
                <VcField
                  :label="$t('PLATFORM.SECURITY.USER.PASSWORD_CHANGED')"
                  :model-value="realDate(item.lastPasswordChangedDate)"
                  type="date-ago"
                />
              </VcCol>
              <VcCol>
                <VcField
                  :label="$t('PLATFORM.SECURITY.USER.PASSWORD_EXPIRED')"
                  :model-value="item.passwordExpired ? $t('PLATFORM.COMMON.YES') : $t('PLATFORM.COMMON.NO')"
                />
              </VcCol>
              <VcCol>
                <VcField
                  :label="$t('PLATFORM.SECURITY.USER.ID')"
                  :model-value="item.id"
                  copyable
                />
              </VcCol>
            </VcRow>
          </div>
        </VcCard>

        <VcCard
          v-if="!isNew"
          :header="$t('PLATFORM.SECURITY.USER.EXTERNAL_LOGINS')"
        >
          <div class="platform-card-body">
            <VcField
              v-for="login in item.logins ?? []"
              :key="`${login.loginProvider}:${login.providerKey}`"
              :label="login.loginProvider"
              :model-value="login.providerKey"
              copyable
            />
            <span
              v-if="!item.logins?.length"
              class="platform-note"
            >
              {{ $t("PLATFORM.SECURITY.USER.NO_EXTERNAL_LOGINS") }}
            </span>
          </div>
        </VcCard>
      </VcForm>
    </VcContainer>
  </VcBlade>
</template>

<script setup lang="ts">
import {
  SecurityClient,
  defineBladeContext,
  notification,
  useApiClient,
  useAsync,
  useBlade,
  useBladeWidgets,
  useLoading,
  usePermissions,
  usePopup,
  useUser,
  type ApplicationUser,
  type IBladeToolbar,
} from "@vc-shell/framework";
import {
  VcBanner,
  VcBlade,
  VcCard,
  VcCol,
  VcContainer,
  VcField,
  VcForm,
  VcInput,
  VcRow,
  VcSelect,
  VcSwitch,
} from "@vc-shell/framework/ui";
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { saveResetItems, usePlatformBladeForm } from "../../composables/blade";
import { modules } from "../../../../shell/modules";
import { api } from "../../api";
import {
  ensureSucceeded,
  loadUserManagementOptions,
  securityCall,
  usePasswordCheck,
  useSecurityLookups,
} from "../../composables/security";
import { allowAll, isAssignable, isRefusal, type UserManagementOptions } from "../../composables/userManagement";
import { getUserSignInMethods } from "../../composables/userSignInMethods";

defineBlade({
  url: "/user",
  name: "PlatformSecurityUserDetails",
  permissions: ["platform:security:access"],
});

const { t } = useI18n({ useScope: "global" });
const { param, openBlade, closeSelf, replaceWith, callParent, exposeToChildren, clearError } = useBlade();
const { hasAccess } = usePermissions();
const { showConfirmation } = usePopup();
const { getApiClient } = useApiClient(SecurityClient);
const lookups = useSecurityLookups();

const isNew = computed(() => !param.value);
const item = ref<ApplicationUser>({ roles: [] });
const locked = ref(false);
// what the signed-in user may do with this account and its roles, as the platform checks it on save
const managementOptions = ref<UserManagementOptions>(allowAll);
const apiKeyCount = ref(0);
const sessionCount = ref(0);
const password = ref("");
const passwordRepeat = ref("");
// a new account gets a password only with platform:security:update:credentials (the platform refuses it otherwise)
const canSetPassword = computed(() => hasAccess("platform:security:update:credentials"));
const setPassword = ref(false);
const isCustomerType = computed(() => !item.value.userType || item.value.userType === "Customer");
const activeSignInMethods = ref(0);
const { errors: passwordErrors, check: checkPassword } = usePasswordCheck(() => item.value.userName, password);

// until the user is loaded the blade has a title of its own: an empty one shows the blade's name in the breadcrumb
const title = computed(() =>
  isNew.value ? t("PLATFORM.SECURITY.USER.NEW_TITLE") : item.value.userName || t("PLATFORM.SECURITY.USER.TITLE"),
);
// seeded accounts carry DateTime.MinValue
const realDate = (date?: Date) => (date && new Date(date).getFullYear() > 1900 ? date : undefined);

// hasAccess is true for an administrator too
const canManageAdministrators = computed(() => hasAccess("platform:security:update:administrator"));
// The account type Administrator is taken only with platform:security:update:administrator: such an account keeps its type
const administratorTypeLocked = computed(
  () => !canManageAdministrators.value && item.value.userType?.toLowerCase() === "administrator",
);

const canManageTarget = computed(() => isNew.value || managementOptions.value.canManage !== false);

// The profile (name, email, status, administrator switch) is edited only by a user who may save it
const canEditProfile = computed(() =>
  isNew.value ? hasAccess("platform:security:create") : canManageTarget.value && hasAccess("platform:security:update"),
);

// An SSO sign-in links by email and a set-password link goes to it: another user's email is changed only with
// platform:security:update:credentials
// (the platform checks its account type scope on save)
const { user: currentUser } = useUser();
const canChangeEmail = computed(
  () => isNew.value || item.value.id === currentUser.value?.id || hasAccess("platform:security:update:credentials"),
);

// A value the options don't list (or no options: the account options could not be read) is still shown
function withCurrent(options: { id: string; title: string }[], value?: string | null) {
  return value && !options.some((x) => x.id === value) ? [...options, { id: value, title: value }] : options;
}

// A new user gets only the account types the signed-in user may create users of; the account type Administrator is given
// or taken only with platform:security:update:administrator
const accountTypeOptions = computed(() =>
  isNew.value
    ? lookups.creatableAccountTypes.value
    : withCurrent(
        lookups.accountTypes.value.filter((x) => canManageAdministrators.value || x.id !== "Administrator"),
        item.value.userType,
      ),
);

// The roles offered: those the signed-in user may assign to this account, and the ones it already has
const roleOptions = computed(() =>
  lookups.roles.value.filter(
    (role) =>
      isAssignable(managementOptions.value, role.name) ||
      (item.value.roles ?? []).some((assigned) => assigned.id === role.id),
  ),
);

// roles are edited as a multi-select (legacy: separate assign/remove blade, saved with the user); a role the signed-in
// user may not assign stays: it may not be removed either
const roleIds = computed({
  get: () => (item.value.roles ?? []).map((r) => r.id!),
  set: (ids: string[]) => {
    const kept = (item.value.roles ?? []).filter(
      (r) => !ids.includes(r.id!) && !isAssignable(managementOptions.value, r.name),
    );
    item.value.roles = [
      ...ids.map((id) => item.value.roles?.find((r) => r.id === id) ?? lookups.roles.value.find((r) => r.id === id)!),
      ...kept,
    ];
  },
});

const valid = computed(
  () =>
    !!item.value.userName &&
    (!isNew.value ||
      !setPassword.value ||
      (!!password.value && !passwordErrors.value && password.value === passwordRepeat.value)),
);

const form = usePlatformBladeForm({
  data: item,
  canSaveOverride: computed(
    () =>
      valid.value &&
      canManageTarget.value &&
      hasAccess(isNew.value ? "platform:security:create" : "platform:security:update"),
  ),
});

const { loading: loadLoading, action: load } = useAsync(async () => {
  const client = await getApiClient();
  await lookups.load();
  if (isNew.value) {
    const creatable = lookups.creatableAccountTypes.value.map((x) => x.id);
    const defaultType = lookups.defaultAccountType.value;
    item.value = {
      roles: [],
      userType: defaultType && creatable.includes(defaultType) ? defaultType : (creatable[0] ?? defaultType),
      status: lookups.defaultAccountStatus.value,
    };
    managementOptions.value = await loadUserManagementOptions(undefined, item.value.userType);
    form.setBaseline();
    return;
  }
  const user = await client.getUserById(param.value!);
  const [options] = await Promise.all([loadUserManagementOptions(user.id), refreshAccount(user.id!)]);
  item.value = user;
  managementOptions.value = options;
  form.setBaseline();
});

// the lock state and the widget counts: what the toolbar actions and the child blades change besides the user itself
async function refreshAccount(userId = item.value.id!) {
  const client = await getApiClient();
  const [lockState, keys, sessions, signIn] = await Promise.all([
    client.isUserLocked(userId),
    client.getUserApiKeys(userId),
    client.searchUserSessions(userId, { userId, take: 0 }),
    getUserSignInMethods(userId).catch(() => undefined),
  ]);
  locked.value = !!lockState.locked;
  activeSignInMethods.value = signIn ? signIn.methods.filter((m) => m.isActive).length : 0;
  apiKeyCount.value = keys?.length ?? 0;
  sessionCount.value = sessions.totalCount ?? 0;
}

// The roles offered follow the account type chosen in the form: the platform answers for the stored type and the new one.
// Only the answer to the latest request counts, so a quick change of the type does not show the roles of the previous one.
let optionsRequest = 0;
watch(
  () => item.value.userType,
  async (accountType, previous) => {
    if (previous === undefined || accountType === previous) return;
    const request = ++optionsRequest;
    const options = await loadUserManagementOptions(isNew.value ? undefined : item.value.id, accountType);
    if (request === optionsRequest) managementOptions.value = options;
  },
);

// unsaved edits here survive an action or a child blade's change (API keys, sessions, password): only its result is re-read
const reload = () => (form.isModified.value ? refreshAccount() : load());

const { loading: saveLoading, action: save } = useAsync(async () => {
  const client = await getApiClient();
  if (isNew.value) {
    ensureSucceeded(
      await securityCall(
        client.create({ ...item.value, password: (setPassword.value && password.value) || undefined }),
      ),
    );
    const created = await client.getUserByName(item.value.userName!);
    notification.success(t("PLATFORM.COMMON.SAVED"));
    form.setBaseline();
    await callParent("reload");
    await replaceWith({ name: "PlatformSecurityUserDetails", param: created.id });
    return;
  }
  try {
    ensureSucceeded(await securityCall(client.update(item.value)));
  } catch (error) {
    // a refusal: show what is stored; any other error (validation, network) keeps the edits for another try
    if (isRefusal(error)) {
      await load();
      // the users list next to it shows the account as it was read before
      await callParent("reload");
    }
    throw error;
  }
  notification.success(t("PLATFORM.COMMON.SAVED"));
  await load();
});

const { loading: actionLoading, action: run } = useAsync<() => Promise<unknown>>(async (fn) => {
  await fn!();
  await reload();
});

const loading = useLoading(loadLoading, saveLoading, actionLoading);

const toolbar = computed<IBladeToolbar[]>(() =>
  isNew.value
    ? [
        {
          id: "create",
          title: t("PLATFORM.COMMON.CREATE"),
          icon: "lucide-save",
          disabled: computed(() => !form.canSave.value),
          clickHandler: () => save(),
        },
      ]
    : [
        ...saveResetItems(form, {
          save: () => save(),
          // the form goes back to what is stored, so an error of the last save no longer applies
          reset: () => {
            clearError();
            return load();
          },
        }),
        {
          id: "lock",
          title: t("PLATFORM.SECURITY.USER.LOCK"),
          icon: "lucide-lock",
          permissions: ["platform:security:update"],
          isVisible: computed(() => !locked.value && canManageTarget.value),
          async clickHandler() {
            if (await showConfirmation(t("PLATFORM.SECURITY.USER.LOCK_CONFIRM", { name: item.value.userName }))) {
              await run(async () =>
                ensureSucceeded(await securityCall((await getApiClient()).lockUser(item.value.id!))),
              );
            }
          },
        },
        {
          id: "unlock",
          title: t("PLATFORM.SECURITY.USER.UNLOCK"),
          icon: "lucide-lock-open",
          permissions: ["platform:security:update"],
          isVisible: computed(() => locked.value && canManageTarget.value),
          clickHandler: () =>
            run(async () => ensureSucceeded(await securityCall((await getApiClient()).unlockUser(item.value.id!)))),
        },
        {
          id: "verify",
          title: t("PLATFORM.SECURITY.USER.SEND_VERIFICATION"),
          icon: "lucide-mail-check",
          permissions: ["platform:security:verifyEmail"],
          isVisible: computed(() => !!item.value.email && !item.value.emailConfirmed),
          disabled: computed(() => form.isModified.value),
          clickHandler: () =>
            run(async () => {
              await (await getApiClient()).sendVerificationEmail(item.value.id!);
              notification.success(t("PLATFORM.SECURITY.USER.VERIFICATION_SENT"));
            }),
        },
        {
          // as the AngularJS account blade did: the storefront signs in as this user (its /account/impersonate page)
          id: "login-on-behalf",
          title: t("PLATFORM.SECURITY.USER.LOGIN_ON_BEHALF"),
          icon: "lucide-user-round-key",
          permissions: ["platform:security:loginOnBehalf"],
          isVisible: computed(() => modules.isInstalled("VirtoCommerce.Store")),
          clickHandler: () => loginOnBehalf(),
        },
        {
          id: "delete",
          title: t("PLATFORM.COMMON.DELETE"),
          icon: "lucide-trash-2",
          permissions: ["platform:security:delete"],
          isVisible: canManageTarget,
          async clickHandler() {
            if (await showConfirmation(t("PLATFORM.SECURITY.USERS.DELETE_CONFIRM", { count: 1 }))) {
              // as the users list does: a refused delete (succeeded=false) shows its error and leaves the blade open
              ensureSucceeded(
                (await securityCall((await getApiClient()).delete([item.value.userName!]))) as unknown as {
                  succeeded?: boolean;
                },
              );
              await callParent("reload");
              await closeSelf({ force: true });
            }
          },
        },
      ],
);

// The user's store's site, signed in as the user. The tab opens in the click (a browser blocks a window opened after an
// await) and gets its address once the store answers; without a store URL it closes and says why.
async function loginOnBehalf() {
  const tab = window.open("about:blank", "_blank");
  const storeId = item.value.storeId;
  const store = storeId
    ? await api<{ url?: string } | null>("GET", `/api/stores/${encodeURIComponent(storeId)}`).catch(() => null)
    : null;
  const url = store?.url?.trim().replace(/\/+$/, "");
  if (!tab || !url) {
    tab?.close();
    notification.error(t("PLATFORM.SECURITY.USER.LOGIN_ON_BEHALF_NO_URL"));
    return;
  }
  tab.opener = null;
  tab.location.href = `${url}/account/impersonate/${encodeURIComponent(item.value.id!)}`;
}

useBladeWidgets([
  {
    id: "PlatformUserSignInMethods",
    icon: "lucide-shield-check",
    title: "PLATFORM.SECURITY.USER_SIGN_IN.TITLE",
    badge: computed(() => activeSignInMethods.value),
    isVisible: computed(() => !isNew.value),
    onClick: () => openBlade({ name: "PlatformSecurityUserSignInMethods", param: item.value.id }),
  },
  {
    id: "PlatformUserApiKeys",
    icon: "lucide-key",
    title: "PLATFORM.SECURITY.APIKEYS.TITLE",
    badge: computed(() => apiKeyCount.value),
    isVisible: computed(() => !isNew.value),
    onClick: () =>
      openBlade({
        name: "PlatformSecurityUserApiKeys",
        param: item.value.id,
        options: { userName: item.value.userName },
      }),
  },
  {
    id: "PlatformUserSessions",
    icon: "lucide-monitor-smartphone",
    title: "PLATFORM.SECURITY.SESSIONS.TITLE",
    badge: computed(() => sessionCount.value),
    isVisible: computed(() => !isNew.value),
    onClick: () => openBlade({ name: "PlatformSecurityUserSessions", param: item.value.id }),
  },
  {
    id: "PlatformUserChanges",
    icon: "lucide-history",
    title: "PLATFORM.SECURITY.CHANGES.TITLE",
    isVisible: computed(() => !isNew.value && hasAccess("platform:changelog:read")),
    onClick: () =>
      openBlade({
        name: "PlatformSecurityUserChanges",
        param: item.value.id,
        options: { userName: item.value.userName },
      }),
  },
  {
    id: "PlatformUserSignInLog",
    icon: "lucide-log-in",
    title: "PLATFORM.SECURITY.SIGNIN.TITLE",
    isVisible: computed(() => !isNew.value && hasAccess("platform:security:sign_in_log:read")),
    onClick: () =>
      openBlade({
        name: "PlatformSecuritySignInLog",
        options: { userId: item.value.id, userName: item.value.userName },
      }),
  },
]);

// the user, for widgets other modules add to this blade (e.g. Customer's linked contact; targetBlades: ["PlatformSecurityUserDetails"])
defineBladeContext({ item });

onMounted(() => load());

exposeToChildren({ reload });
</script>
