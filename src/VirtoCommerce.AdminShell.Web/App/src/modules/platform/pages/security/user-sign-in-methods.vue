<template>
  <VcBlade
    :title="$t('PLATFORM.SECURITY.USER_SIGN_IN.TITLE')"
    :subtitle="data?.userName"
    :toolbar-items="toolbar"
    :loading="loading"
    :modified="isDirty"
    width="50%"
  >
    <VcContainer>
      <p
        v-if="!data || data.canUpdateMethods"
        class="platform-usim__intro"
      >
        {{ $t("PLATFORM.SECURITY.USER_SIGN_IN.INTRO") }}
      </p>

      <VcBanner
        v-if="data && !data.canUpdateMethods"
        variant="info"
        icon="lucide-lock"
      >
        {{
          data.canUpdateKeys || data.canSetPassword
            ? $t("PLATFORM.SECURITY.USER_SIGN_IN.KEYS_ONLY")
            : $t("PLATFORM.SECURITY.USER_SIGN_IN.READ_ONLY")
        }}
      </VcBanner>

      <VcBanner
        v-if="noActiveMethod"
        variant="warning"
        icon="lucide-triangle-alert"
      >
        {{ $t("PLATFORM.SECURITY.USER_SIGN_IN.NONE_ACTIVE") }}
      </VcBanner>

      <section
        v-for="method in rows"
        :key="method.name"
        class="platform-usim"
        :class="{ 'platform-usim--off': !method.isActive }"
        :aria-labelledby="`platform-usim-${method.name}`"
      >
        <header class="platform-usim__head">
          <span
            class="platform-usim__icon"
            aria-hidden="true"
          >
            <img
              v-if="method.logo"
              :src="method.logo"
              alt=""
            />
            <VcIcon
              v-else
              :icon="method.icon"
              size="m"
            />
          </span>
          <div class="platform-usim__titles">
            <h3
              :id="`platform-usim-${method.name}`"
              class="platform-usim__title"
            >
              {{ method.title }}
            </h3>
            <span class="platform-usim__state">{{ method.state }}</span>
            <span
              v-if="method.isCustom"
              class="platform-usim__default"
            >
              {{
                $t("PLATFORM.SECURITY.USER_SIGN_IN.DEFAULT_IS", {
                  type: data?.accountType || "-",
                  state: method.isActiveByDefault
                    ? $t("PLATFORM.SECURITY.USER_SIGN_IN.ON")
                    : $t("PLATFORM.SECURITY.USER_SIGN_IN.OFF"),
                })
              }}
            </span>
          </div>
          <!-- where the state comes from: the account type defaults, or a setting of the account -->
          <span
            class="platform-usim__origin"
            :class="{ 'platform-usim__origin--custom': method.isCustom }"
            :title="
              method.isCustom
                ? $t('PLATFORM.SECURITY.USER_SIGN_IN.CUSTOM_HINT')
                : $t('PLATFORM.SECURITY.USER_SIGN_IN.DEFAULT_HINT', { type: data?.accountType || '-' })
            "
          >
            {{
              method.isCustom
                ? $t("PLATFORM.SECURITY.USER_SIGN_IN.CUSTOM")
                : $t("PLATFORM.SECURITY.USER_SIGN_IN.DEFAULT")
            }}
          </span>
          <!-- the switch shows the state to a user who may change it; a read-only user sees the state as a status -->
          <VcStatus
            v-if="!data?.canUpdateMethods"
            :variant="method.isActive ? 'success' : 'warning'"
          >
            {{ method.isActive ? $t("PLATFORM.SECURITY.USER_SIGN_IN.ON") : $t("PLATFORM.SECURITY.USER_SIGN_IN.OFF") }}
          </VcStatus>
          <!-- a user who may not turn methods on or off sees the state only, not a control it cannot use -->
          <VcSwitch
            v-if="data?.canUpdateMethods"
            :model-value="method.isActive"
            :disabled="loading"
            :aria-label="`${$t('PLATFORM.SECURITY.USER_SIGN_IN.ACTIVE')}: ${method.title}`"
            @update:model-value="(value?: boolean) => toggle(method.name, !!value)"
          />
        </header>

        <p
          v-if="method.warning"
          class="platform-usim__warning"
        >
          <VcIcon
            icon="lucide-info"
            size="s"
          />
          {{ method.warning }}
        </p>

        <!-- the password: what a support user can do with it -->
        <div
          v-if="
            method.kind === 'Password' &&
            method.isActive &&
            method.savedActive &&
            (data?.canUpdateKeys || data?.canSetPassword)
          "
          class="platform-usim__buttons"
        >
          <!-- a link goes to the user's own email (signInKeys); a temporary password is known to whoever sets it (password) -->
          <VcButton
            v-if="data?.canUpdateKeys"
            size="sm"
            outline
            icon="lucide-mail"
            :disabled="loading || isDirty || !data?.hasEmail"
            :title="data?.hasEmail ? undefined : $t('PLATFORM.SECURITY.USER_SIGN_IN.NO_EMAIL')"
            @click="sendLink()"
          >
            {{ $t("PLATFORM.SECURITY.USER_SIGN_IN.SEND_LINK") }}
          </VcButton>
          <VcButton
            v-if="data?.canSetPassword"
            size="sm"
            outline
            icon="lucide-key-round"
            :disabled="loading || isDirty"
            @click="temporaryPassword()"
          >
            {{ $t("PLATFORM.SECURITY.USER_SIGN_IN.TEMPORARY_PASSWORD") }}
          </VcButton>
        </div>

        <!-- linked SSO logins and passkeys -->
        <ul
          v-if="method.kind !== 'Password' && method.keys.length"
          class="platform-usim__keys"
        >
          <li
            v-for="key in method.keys"
            :key="key.id"
            class="platform-usim__key"
          >
            <VcIcon
              class="platform-usim__key-icon"
              :icon="method.kind === 'External' ? 'lucide-link' : 'lucide-fingerprint'"
              size="m"
              aria-hidden="true"
            />
            <div class="platform-usim__key-body">
              <span
                class="platform-usim__key-name"
                :title="key.id"
                >{{ key.name || key.id }}</span
              >
              <span
                v-if="key.createdDate"
                class="platform-usim__key-details"
                >{{ $t("PLATFORM.SIGN_IN_METHODS.CREATED", { date: date(key.createdDate) }) }}</span
              >
            </div>
            <VcButton
              v-if="method.canDeleteKey"
              size="sm"
              text
              :icon="method.kind === 'External' ? 'lucide-unlink' : 'lucide-shield-off'"
              :disabled="loading"
              @click="removeKey(method, key)"
            >
              {{
                method.kind === "External"
                  ? $t("PLATFORM.SECURITY.USER_SIGN_IN.UNLINK")
                  : $t("PLATFORM.SECURITY.USER_SIGN_IN.REVOKE")
              }}
            </VcButton>
          </li>
        </ul>
      </section>
    </VcContainer>
  </VcBlade>
</template>

<script setup lang="ts">
// The sign-in methods of one account (VCST-7360), as a security officer manages them: which methods the account may use
// (platform:security:update:signInMethods), and its keys: a set-password link, a temporary password, an unlinked SSO
// login, a revoked passkey (platform:security:update:signInKeys). The platform checks both, with their account type scopes.
import { notification, useAsync, useBlade, useLoading, usePopup, type IBladeToolbar } from "@vc-shell/framework";
import { VcBanner, VcBlade, VcButton, VcContainer, VcIcon, VcStatus, VcSwitch } from "@vc-shell/framework/ui";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { rootedUrl } from "../../../../utils/url";
import { regionalSettings } from "../../../../shell/regionalSettings";
import { signInMethods } from "../../../../shell/signInMethods";
import { ensureSucceeded, securityCall } from "../../composables/security";
import {
  removeUserSignInKey,
  sendSetPasswordLink,
  getUserSignInMethods,
  updateUserSignInMethods,
  type UserSignInKey,
  type UserSignInMethod,
  type UserSignInMethods,
} from "../../composables/userSignInMethods";

defineBlade({
  url: "/user-sign-in-methods",
  name: "PlatformSecurityUserSignInMethods",
  permissions: ["platform:security:access"],
});

const { t } = useI18n({ useScope: "global" });
const { param, openBlade, callParent, exposeToChildren } = useBlade();
const { showConfirmation } = usePopup();

const data = ref<UserSignInMethods>();
// the switches as edited, saved together: true or false is a setting of the account, null follows the account type defaults
const states = ref<Record<string, boolean | null>>({});

// the icon of a method its provider gives none, by kind
const kindIcons = new Map<string, string>([
  ["Password", "lucide-lock"],
  ["External", "lucide-globe"],
  ["OTP", "lucide-mail"],
]);

const savedState = (m: UserSignInMethod) => (m.isCustom ? m.isActive : null);
const isActive = (m: UserSignInMethod) => states.value[m.name] ?? !!m.isActiveByDefault;

const isDirty = computed(() => (data.value?.methods ?? []).some((m) => states.value[m.name] !== savedState(m)));
const noActiveMethod = computed(() => !!data.value?.methods.length && data.value.methods.every((m) => !isActive(m)));
const hasCustom = computed(() => (data.value?.methods ?? []).some((m) => states.value[m.name] != null));

const date = (value?: string) => regionalSettings.formatDate(value, { dateStyle: "medium" }) || undefined;

function title(method: UserSignInMethod) {
  if (method.kind === "Password") return t("PLATFORM.SIGN_IN_METHODS.PASSWORD");
  return signInMethods.get(method.name)?.title?.() ?? (method.displayName || method.name);
}

function state(method: UserSignInMethod) {
  const count = method.keys?.length ?? 0;
  if (method.kind === "Password") {
    return count ? t("PLATFORM.SECURITY.USER_SIGN_IN.PASSWORD_SET") : t("PLATFORM.SECURITY.USER_SIGN_IN.NO_PASSWORD");
  }
  if (method.kind === "External") {
    return count
      ? t("PLATFORM.SECURITY.USER_SIGN_IN.LINKED", { count }, count)
      : t("PLATFORM.SECURITY.USER_SIGN_IN.NOT_LINKED");
  }
  if (method.kind === "OTP") return t("PLATFORM.SECURITY.USER_SIGN_IN.ONE_TIME_CODE");
  return count
    ? t("PLATFORM.SECURITY.USER_SIGN_IN.KEYS", { count }, count)
    : t("PLATFORM.SECURITY.USER_SIGN_IN.NO_KEYS");
}

function warning(method: UserSignInMethod) {
  const active = isActive(method);
  if (method.isActive && !active) {
    return method.kind === "Password" && method.keys?.length
      ? t("PLATFORM.SECURITY.USER_SIGN_IN.WILL_REMOVE_PASSWORD")
      : t("PLATFORM.SECURITY.USER_SIGN_IN.WILL_SIGN_OUT");
  }
  if (!method.isActive && active && method.kind === "Password")
    return t("PLATFORM.SECURITY.USER_SIGN_IN.WILL_NEED_PASSWORD");
  return undefined;
}

// the password first, then the methods by name
const rows = computed(() =>
  [...(data.value?.methods ?? [])]
    .sort((a, b) => Number(b.kind === "Password") - Number(a.kind === "Password") || title(a).localeCompare(title(b)))
    .map((method) => ({
      ...method,
      keys: method.keys ?? [],
      title: title(method),
      icon: signInMethods.get(method.name)?.icon ?? kindIcons.get(method.kind ?? "") ?? "lucide-fingerprint",
      logo: rootedUrl(method.logoUrl),
      isActive: isActive(method),
      isCustom: states.value[method.name] != null,
      savedActive: method.isActive,
      state: state(method),
      warning: warning(method),
    })),
);
type Row = (typeof rows.value)[number];

// switching a method to its account type default makes it follow the default again; the other value is a setting of the account
function toggle(name: string, value: boolean) {
  const method = data.value?.methods.find((m) => m.name === name);
  states.value = { ...states.value, [name]: method && value === !!method.isActiveByDefault ? null : value };
}

function resetAllToDefaults() {
  states.value = Object.fromEntries((data.value?.methods ?? []).map((m) => [m.name, null]));
}

function resetStates() {
  states.value = Object.fromEntries((data.value?.methods ?? []).map((m) => [m.name, savedState(m)]));
}

const { loading: loadLoading, action: load } = useAsync(async () => {
  data.value = await securityCall(getUserSignInMethods(param.value!));
  resetStates();
});

async function changed() {
  await callParent("reload").catch(() => undefined);
}

const { loading: saveLoading, action: save } = useAsync(async () => {
  const turnedOff = (data.value?.methods ?? []).filter((m) => m.isActive && !isActive(m));
  if (turnedOff.length) {
    // every method turned off is named, then what else the save does: the password removed, no way to sign in left
    const user = data.value?.userName;
    const message = [
      t("PLATFORM.SECURITY.USER_SIGN_IN.CONFIRM_OFF", { user, methods: turnedOff.map(title).join(", ") }),
      turnedOff.some((m) => m.kind === "Password" && m.keys?.length) &&
        t("PLATFORM.SECURITY.USER_SIGN_IN.CONFIRM_OFF_PASSWORD"),
      noActiveMethod.value && t("PLATFORM.SECURITY.USER_SIGN_IN.CONFIRM_OFF_ALL", { user }),
    ]
      .filter(Boolean)
      .join(" ");
    if (!(await showConfirmation(message))) return;
  }
  data.value = await securityCall(
    updateUserSignInMethods(
      param.value!,
      Object.entries(states.value).map(([name, setting]) => ({ name, isActive: setting })),
    ),
  );
  resetStates();
  notification.success(t("PLATFORM.COMMON.SAVED"));
  await changed();
});

const { loading: keyLoading, action: runKey } = useAsync<() => Promise<unknown>>(async (work) => {
  await work!();
  await load();
  await changed();
});

const loading = useLoading(loadLoading, saveLoading, keyLoading);

async function removeKey(method: Row, key: UserSignInKey) {
  const message =
    method.kind === "External"
      ? t("PLATFORM.SECURITY.USER_SIGN_IN.CONFIRM_UNLINK", { method: method.title, user: data.value?.userName })
      : t("PLATFORM.SECURITY.USER_SIGN_IN.CONFIRM_REVOKE", {
          key: key.name || key.id,
          user: data.value?.userName,
        });
  if (!(await showConfirmation(message))) return;
  await runKey(async () => {
    await securityCall(removeUserSignInKey(param.value!, method.name, key.id!));
    notification.success(
      method.kind === "External"
        ? t("PLATFORM.SECURITY.USER_SIGN_IN.UNLINKED")
        : t("PLATFORM.SECURITY.USER_SIGN_IN.REVOKED"),
    );
  });
}

async function sendLink() {
  if (!(await showConfirmation(t("PLATFORM.SECURITY.USER_SIGN_IN.CONFIRM_SEND_LINK", { user: data.value?.userName }))))
    return;
  await runKey(async () => {
    ensureSucceeded(await securityCall(sendSetPasswordLink(param.value!)));
    notification.success(t("PLATFORM.SECURITY.USER_SIGN_IN.LINK_SENT"));
  });
}

function temporaryPassword() {
  openBlade({
    name: "PlatformSecurityUserPassword",
    param: data.value?.userName,
    options: { userId: param.value, temporary: true },
  });
}

const toolbar = ref<IBladeToolbar[]>([
  {
    id: "save",
    title: t("PLATFORM.COMMON.SAVE"),
    icon: "lucide-save",
    disabled: computed(() => !isDirty.value || !data.value?.canUpdateMethods),
    clickHandler: () => save(),
  },
  {
    id: "reset",
    title: t("PLATFORM.COMMON.RESET"),
    icon: "lucide-undo-2",
    disabled: computed(() => !isDirty.value),
    clickHandler: () => resetStates(),
  },
  // returns every method to the account type defaults, apart from undoing the edits
  {
    id: "defaults",
    title: t("PLATFORM.SECURITY.USER_SIGN_IN.RESET_ALL"),
    icon: "lucide-rotate-ccw",
    separator: "left",
    isVisible: computed(() => !!data.value?.canUpdateMethods),
    disabled: computed(() => !hasCustom.value || loading.value),
    clickHandler: () => resetAllToDefaults(),
  },
]);

// the temporary password blade reloads the methods (the password is set now)
exposeToChildren({
  reload: async () => {
    await load();
    await changed();
  },
});

load();
</script>

<style lang="scss">
.platform-usim__intro {
  color: var(--color-neutral-600);
  font-size: 13px;
  line-height: 1.5;
  margin: 0 0 12px;
}

.platform-usim {
  background: var(--color-neutral-0, #fff);
  border: 1px solid var(--color-neutral-200);
  border-radius: 12px;
  margin-top: 12px;
  padding: 14px 16px;
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease;

  &--off {
    background: var(--color-neutral-50);

    .platform-usim__icon,
    .platform-usim__title {
      opacity: 0.6;
    }
  }
}

.platform-usim__head {
  align-items: center;
  display: flex;
  gap: 12px;
}

.platform-usim__icon {
  align-items: center;
  background: var(--color-neutral-100);
  border-radius: 10px;
  color: var(--color-neutral-700);
  display: inline-flex;
  flex-shrink: 0;
  height: 36px;
  justify-content: center;
  width: 36px;

  img {
    height: 20px;
    object-fit: contain;
    width: 20px;
  }
}

.platform-usim__titles {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.platform-usim__title {
  color: var(--color-neutral-900);
  font-size: 15px;
  font-weight: 600;
  margin: 0;
}

.platform-usim__state {
  color: var(--color-neutral-500);
  font-size: 12px;
}

.platform-usim__default {
  color: var(--color-neutral-500);
  font-size: 12px;
}

.platform-usim__origin {
  background: var(--color-neutral-100);
  border-radius: 999px;
  color: var(--color-neutral-700);
  flex-shrink: 0;
  font-size: 11px;
  font-weight: 500;
  line-height: 18px;
  padding: 0 8px;

  &--custom {
    background: var(--color-warning-50, #fff8e6);
    color: var(--color-warning-700, #8a5a00);
  }
}

.platform-usim__warning {
  align-items: center;
  background: var(--color-warning-50, #fff8e6);
  border-radius: 8px;
  color: var(--color-warning-700, #8a5a00);
  display: flex;
  font-size: 12px;
  gap: 6px;
  margin: 12px 0 0;
  padding: 8px 10px;
}

.platform-usim__buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
  padding-left: 48px;
}

.platform-usim__keys {
  display: flex;
  flex-direction: column;
  gap: 8px;
  list-style: none;
  margin: 12px 0 0;
  padding: 0 0 0 48px;
}

.platform-usim__key {
  align-items: center;
  background: var(--color-neutral-50);
  border: 1px solid var(--color-neutral-200);
  border-radius: 10px;
  display: flex;
  gap: 12px;
  min-height: 48px;
  padding: 6px 8px 6px 12px;
}

.platform-usim__key-icon {
  color: var(--color-neutral-500);
  flex-shrink: 0;
}

.platform-usim__key-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.platform-usim__key-name {
  color: var(--color-neutral-900);
  font-size: 13px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.platform-usim__key-details {
  color: var(--color-neutral-500);
  font-size: 12px;
}
</style>
