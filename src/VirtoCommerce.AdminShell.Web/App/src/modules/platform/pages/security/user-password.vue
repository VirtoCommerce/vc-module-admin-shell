<template>
  <VcBlade
    :title="
      options?.temporary ? $t('PLATFORM.SECURITY.USER_SIGN_IN.TEMPORARY_PASSWORD') : $t('SHELL.ACCOUNT.CHANGE_PASSWORD')
    "
    :subtitle="param"
    :toolbar-items="toolbar"
    :loading="loading"
    width="40%"
  >
    <VcContainer>
      <VcForm class="platform-form">
        <p
          v-if="options?.temporary"
          class="platform-note"
        >
          {{ $t("PLATFORM.SECURITY.USER_SIGN_IN.TEMPORARY_HINT") }}
        </p>
        <VcInput
          v-model="newPassword"
          type="password"
          autocomplete="new-password"
          :label="$t('PLATFORM.SECURITY.USER.NEW_PASSWORD')"
          required
          :error-message="errors"
          @update:model-value="check"
        />
        <VcSwitch
          v-if="!options?.temporary"
          v-model="forceChange"
          :label="$t('PLATFORM.SECURITY.USER.FORCE_CHANGE')"
        />
      </VcForm>
    </VcContainer>
  </VcBlade>
</template>

<script setup lang="ts">
import {
  SecurityClient,
  notification,
  useApiClient,
  useAsync,
  useBlade,
  type IBladeToolbar,
} from "@vc-shell/framework";
import { VcBlade, VcContainer, VcForm, VcInput, VcSwitch } from "@vc-shell/framework/ui";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { ensureSucceeded, securityCall, usePasswordCheck } from "../../composables/security";
import { decodeBladeParam } from "../../composables/bladeParam";
import { setTemporaryPassword } from "../../composables/userSignInMethods";

defineBlade({
  url: "/password",
  name: "PlatformSecurityUserPassword",
  // a support user with platform:security:update:signInKeys sets a temporary password from the sign-in methods blade
  permissions: ["platform:security:access"],
});

const { t } = useI18n({ useScope: "global" });
const { param: rawParam, options, closeSelf, callParent } = useBlade<{ userId?: string; temporary?: boolean }>();
// the user name, also when the blade was opened from the address
const param = computed(() => decodeBladeParam(rawParam.value));
const { getApiClient } = useApiClient(SecurityClient);

const newPassword = ref("");
const forceChange = ref(true);
const { errors, check } = usePasswordCheck(() => param.value, newPassword);

const { loading, action: reset } = useAsync(async () => {
  ensureSucceeded(
    await securityCall(
      options.value?.temporary && options.value.userId
        ? setTemporaryPassword(options.value.userId, newPassword.value)
        : (await getApiClient()).resetPassword(param.value!, {
            newPassword: newPassword.value,
            forcePasswordChangeOnNextSignIn: forceChange.value,
          }),
    ),
  );
  notification.success(t("PLATFORM.SECURITY.USER.PASSWORD_CHANGED_OK"));
  await callParent("reload");
  await closeSelf();
});

const toolbar = ref<IBladeToolbar[]>([
  {
    id: "ok",
    title: t("PLATFORM.COMMON.SAVE"),
    icon: "lucide-save",
    disabled: computed(() => !newPassword.value || !!errors.value),
    clickHandler: () => reset(),
  },
]);
</script>
