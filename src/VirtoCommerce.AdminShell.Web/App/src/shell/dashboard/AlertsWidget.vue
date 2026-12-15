<!-- Alerts and Notifications (Dashboard.jsx AlertsWidget): the user's unread platform notifications
     (job results, exports, system messages), live over SignalR; dismissing one marks it read, on the server too. "View all" opens the
     Notifications screen with every notification the platform keeps. -->
<template>
  <DashboardWidgetCard
    :header="$t('SHELL.DASHBOARD.ALERTS.TITLE')"
    icon="lucide-bell"
  >
    <!-- "View all": in the header; on a phone under the list, where the header has no room beside the title -->
    <template
      v-if="!isMobile"
      #actions
    >
      <button
        type="button"
        class="dash-view-all"
        @click="router.push({ path: NOTIFICATIONS_ROUTE })"
      >
        {{ $t("SHELL.DASHBOARD.VIEW_ALL") }}
        <VcIcon
          icon="lucide-arrow-right"
          size="xs"
        />
      </button>
    </template>
    <template
      v-if="isMobile"
      #footer
    >
      <button
        type="button"
        class="dash-view-all"
        @click="router.push({ path: NOTIFICATIONS_ROUTE })"
      >
        {{ $t("SHELL.DASHBOARD.VIEW_ALL") }}
        <VcIcon
          icon="lucide-arrow-right"
          size="xs"
        />
      </button>
    </template>
    <template #content>
      <div
        v-if="alerts.length"
        class="dash-alerts"
      >
        <div
          v-for="alert in alerts"
          :key="alert.id"
          class="dash-alert"
          :class="`dash-alert--${kindOf(alert)}`"
        >
          <div class="dash-alert__body">
            <div class="dash-alert__title">{{ alert.title || alert.notifyType }}</div>
            <div
              v-if="alert.description"
              class="dash-alert__text"
            >
              {{ alert.description }}
            </div>
            <div class="dash-alert__date">{{ formatWhen(alert.created) }}</div>
          </div>
          <button
            type="button"
            class="dash-dismiss"
            :title="$t('SHELL.DASHBOARD.DISMISS')"
            :aria-label="$t('SHELL.DASHBOARD.DISMISS')"
            @click="dismiss(alert)"
          >
            <VcIcon
              icon="lucide-x"
              size="s"
            />
          </button>
        </div>
      </div>
      <div
        v-else
        class="dash-empty"
      >
        <VcIcon
          icon="lucide-bell-ring"
          size="xl"
        />
        <strong>{{ $t("SHELL.DASHBOARD.ALERTS.EMPTY") }}</strong>
        <span>{{ $t("SHELL.DASHBOARD.ALERTS.EMPTY_HINT") }}</span>
      </div>
    </template>
  </DashboardWidgetCard>
</template>

<script lang="ts" setup>
import { DashboardWidgetCard, notification, useNotificationStore, useResponsive } from "@vc-shell/framework";
import { VcIcon } from "@vc-shell/framework/ui";
import { computed, onMounted } from "vue";
import { useRouter } from "vue-router";
import { NOTIFICATIONS_ROUTE, markNotificationRead, notificationKind, type ShellNotification } from "../notifications";
import { formatWhen } from "./api";

const store = useNotificationStore();
const router = useRouter();
const { isMobile } = useResponsive();

onMounted(() => {
  if (!store.history.value.length) store.loadHistory();
});

const alerts = computed(() =>
  (store.history.value as ShellNotification[])
    .filter((x) => x.isNew)
    .sort((a, b) => new Date(b.created ?? 0).getTime() - new Date(a.created ?? 0).getTime())
    .slice(0, 3),
);

// read here, in the bell and on My notifications; the server saves it, so it stays dismissed after a reload
async function dismiss(alert: ShellNotification) {
  store.markAsRead(alert);
  if (!alert.id) return;
  try {
    await markNotificationRead(alert.id);
  } catch (error) {
    notification.error((error as Error).message);
  }
}

// the card's stripe: a running or canceled job and an informational message take the default one
function kindOf(alert: ShellNotification): "danger" | "success" | "info" {
  const kind = notificationKind(alert);
  return kind === "danger" || kind === "success" ? kind : "info";
}
</script>
