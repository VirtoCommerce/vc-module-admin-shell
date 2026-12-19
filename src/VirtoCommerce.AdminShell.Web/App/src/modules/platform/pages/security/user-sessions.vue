<template>
  <VcBlade
    :title="$t('PLATFORM.SECURITY.SESSIONS.TITLE')"
    :toolbar-items="toolbar"
    :loading="loading"
    width="50%"
  >
    <VcDataTable
      v-model:selection="selection"
      selection-mode="multiple"
      :items="sessions"
      :total-count="totalCount"
      :state-key="'PLATFORM_USER_SESSIONS_V2'"
      :empty-state="{ icon: 'lucide-monitor-smartphone', title: $t('PLATFORM.SECURITY.SESSIONS.EMPTY') }"
    >
      <!-- the browser or app is what tells sessions apart: it wraps, with the IP address underneath -->
      <VcColumn
        id="userAgent"
        :title="$t('PLATFORM.SECURITY.SESSIONS.USER_AGENT')"
        always-visible
      >
        <template #body="{ data }">
          <div class="platform-session">
            <span class="platform-session__agent">{{ data.userAgent || "—" }}</span>
            <span class="platform-session__ip">{{ data.ipAddress }}</span>
          </div>
        </template>
      </VcColumn>
      <!-- when it started and when it ends, in one column that wraps instead of cutting the dates off -->
      <VcColumn
        id="createdDate"
        :title="$t('PLATFORM.SECURITY.USER.CREATED')"
        width="44%"
      >
        <template #body="{ data }">
          <div class="platform-session">
            <span>{{ when(data.createdDate) }}</span>
            <span class="platform-session__ip"
              >{{ $t("PLATFORM.SECURITY.SESSIONS.EXPIRES") }}: {{ when(data.expirationDate) }}</span
            >
          </div>
        </template>
      </VcColumn>
    </VcDataTable>
  </VcBlade>
</template>

<script setup lang="ts">
import { regionalSettings } from "../../../../shell/regionalSettings";
import {
  SecurityClient,
  useApiClient,
  useAsync,
  useBlade,
  useLoading,
  usePopup,
  type IBladeToolbar,
  type UserSession,
} from "@vc-shell/framework";
import { VcBlade, VcColumn, VcDataTable } from "@vc-shell/framework/ui";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { refreshItem } from "../../composables/blade";

defineBlade({
  url: "/sessions",
  name: "PlatformSecurityUserSessions",
  permissions: ["platform:security:access"],
});

const { t } = useI18n({ useScope: "global" });
const { param, callParent } = useBlade();
const { showConfirmation } = usePopup();
const { getApiClient } = useApiClient(SecurityClient);

const sessions = ref<UserSession[]>([]);
const totalCount = ref(0);
const selection = ref<UserSession[]>([]);

const { loading: loadLoading, action: load } = useAsync(async () => {
  const result = await (await getApiClient()).searchUserSessions(param.value!, { userId: param.value, take: 100 });
  sessions.value = result.results ?? [];
  totalCount.value = result.totalCount ?? 0;
  selection.value = [];
});

const { loading: terminateLoading, action: terminate } = useAsync<string[] | undefined>(async (ids) => {
  const client = await getApiClient();
  if (ids) await Promise.all(ids.map((id) => client.terminateUserSession(param.value!, id)));
  else await client.terminateAllUserSessions(param.value!);
  await load();
  await callParent("reload");
});

const loading = useLoading(loadLoading, terminateLoading);

const toolbar = ref<IBladeToolbar[]>([
  refreshItem(() => load()),
  {
    id: "terminate",
    title: t("PLATFORM.SECURITY.SESSIONS.TERMINATE"),
    icon: "lucide-log-out",
    permissions: ["platform:security:revokeToken"],
    disabled: computed(() => !selection.value.length),
    async clickHandler() {
      if (
        await showConfirmation(t("PLATFORM.SECURITY.SESSIONS.TERMINATE_CONFIRM", { count: selection.value.length }))
      ) {
        await terminate(selection.value.map((s) => s.id!));
      }
    },
  },
  {
    id: "terminateAll",
    title: t("PLATFORM.SECURITY.SESSIONS.TERMINATE_ALL"),
    icon: "lucide-circle-x",
    permissions: ["platform:security:revokeToken"],
    disabled: computed(() => !sessions.value.length),
    async clickHandler() {
      if (await showConfirmation(t("PLATFORM.SECURITY.SESSIONS.TERMINATE_ALL_CONFIRM"))) {
        await terminate(undefined);
      }
    },
  },
]);

load();

// a date in the user's regional format, short enough for a narrow blade
const when = (value?: Date | string) =>
  value ? regionalSettings.formatDateTime(value, { dateStyle: "medium", timeStyle: "short" }) : "—";
</script>

<style lang="scss">
.platform-session {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  &__agent {
    white-space: normal;
    overflow-wrap: anywhere;
  }
  &__ip {
    font-size: 12px;
    color: var(--color-neutral-500);
  }
}
</style>
