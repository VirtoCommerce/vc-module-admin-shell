<!-- My notifications: every notification the platform keeps for the current user (job results, exports, system messages),
     newest first, a page at a time. The bell and the dashboard's "Alerts and notifications" show only the latest ones and
     open this screen with "View all". The platform's search returns only the user's own notifications. -->
<template>
  <VcBlade
    :title="$t('PLATFORM.NOTIFICATIONS.TITLE')"
    :toolbar-items="toolbar"
    :loading="loading"
    width="70%"
  >
    <VcDataTable
      :items="notifications"
      :total-count="totalCount"
      :pagination="pagination"
      :state-key="'PLATFORM_NOTIFICATIONS'"
      :row-class="rowClass"
      :row-actions="rowActions"
      :empty-state="{ icon: 'lucide-bell-ring', title: $t('PLATFORM.NOTIFICATIONS.EMPTY') }"
      @row-click="(e: { data: ShellNotification }) => markRead(e.data)"
      @pagination-click="pagination.goToPage"
    >
      <VcColumn
        id="status"
        :title="$t('PLATFORM.NOTIFICATIONS.STATUS')"
        :width="statusWidth"
        mobile-role="status"
      >
        <template #body="{ data }">
          <div class="tw-inline-flex">
            <VcStatus :variant="STATUS[notificationKind(data)].variant">
              {{ $t(STATUS[notificationKind(data)].label) }}
            </VcStatus>
          </div>
        </template>
      </VcColumn>
      <VcColumn
        id="title"
        :title="$t('PLATFORM.NOTIFICATIONS.NOTIFICATION')"
        always-visible
        mobile-role="title"
      >
        <template #body="{ data }">
          <div class="platform-notifications__cell">
            <span
              class="platform-notifications__dot"
              :class="{ 'platform-notifications__dot--new': data.isNew }"
              :aria-label="data.isNew ? $t('PLATFORM.NOTIFICATIONS.UNREAD') : undefined"
              :role="data.isNew ? 'img' : undefined"
            />
            <NotificationCell :notification="data" />
            <!-- on a phone the date goes under the text, aligned with it, instead of a labelled field -->
            <div class="platform-notifications__when">{{ formatDate(data.created) }}</div>
          </div>
        </template>
      </VcColumn>
      <VcColumn
        id="created"
        :title="$t('PLATFORM.NOTIFICATIONS.DATE')"
        type="datetime"
        width="180px"
      />
    </VcDataTable>
  </VcBlade>
</template>

<script setup lang="ts">
import {
  PushNotificationClient,
  notification,
  useApiClient,
  useAsync,
  useDataTablePagination,
  useNotificationStore,
  type IActionBuilderResult,
  type IBladeToolbar,
} from "@vc-shell/framework";
import { VcBlade, VcColumn, VcDataTable, VcStatus } from "@vc-shell/framework/ui";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { refreshItem } from "../../composables/blade";
import { PAGE_SIZE } from "../../composables/list";
import {
  markNotificationRead,
  notificationKind,
  onPushNotification,
  type NotificationKind,
  type ShellNotification,
} from "../../../../shell/notifications";
import { regionalSettings } from "../../../../shell/regionalSettings";
import NotificationCell from "./notification-cell.vue";

defineBlade({
  url: "/my-notifications",
  name: "PlatformMyNotifications",
  isWorkspace: true,
});

const STATUS: Record<
  NotificationKind,
  { variant: "danger" | "warning" | "success" | "info" | "primary"; label: string }
> = {
  danger: { variant: "danger", label: "PLATFORM.NOTIFICATIONS.KIND.FAILED" },
  canceled: { variant: "warning", label: "PLATFORM.NOTIFICATIONS.KIND.CANCELED" },
  success: { variant: "success", label: "PLATFORM.NOTIFICATIONS.KIND.SUCCEEDED" },
  running: { variant: "primary", label: "PLATFORM.NOTIFICATIONS.KIND.RUNNING" },
  info: { variant: "info", label: "PLATFORM.NOTIFICATIONS.KIND.INFO" },
};

const { t } = useI18n({ useScope: "global" });

// wide enough for the longest status in the UI's language ("Fehlgeschlagen"): the label, then the badge's dot and
// padding (42px) and the cell's padding (36px), with some room to spare
const measure = document.createElement("canvas").getContext("2d");
function labelWidth(label: string) {
  if (!measure) return label.length * 7;
  measure.font = `500 12px ${getComputedStyle(document.body).fontFamily}`;
  return measure.measureText(label).width;
}
const statusWidth = computed(
  () => `${Math.ceil(Math.max(...Object.values(STATUS).map((x) => labelWidth(t(x.label))))) + 88}px`,
);

// as the Date column shows it: the user's regional format and time zone
const formatDate = (value?: string | Date) => regionalSettings.formatDateTime(value);
const store = useNotificationStore();
const { getApiClient } = useApiClient(PushNotificationClient);

const notifications = ref<ShellNotification[]>([]);
const totalCount = ref(0);
const newCount = ref(0);
const pagination = useDataTablePagination({ stateKey: "PLATFORM_NOTIFICATIONS", pageSize: PAGE_SIZE, totalCount });

// the platform sorts by date, newest first, and searches only the current user's notifications
const { loading, action: load } = useAsync(async () => {
  const client = await getApiClient();
  const result = await client.searchPushNotification({
    skip: pagination.skip,
    take: PAGE_SIZE,
  });
  notifications.value = (result.notifyEvents ?? []) as ShellNotification[];
  totalCount.value = result.totalCount ?? 0;
  newCount.value = result.newCount ?? 0;
  // a page past the last one (an old link, or fewer notifications since): the last page instead
  if (!notifications.value.length && totalCount.value && pagination.skip >= totalCount.value) {
    pagination.goToPage(Math.ceil(totalCount.value / PAGE_SIZE));
  }
});

/** Marked read here, in the bell and on the dashboard; the server saves it. Opening a notification reads it. */
async function markRead(item: ShellNotification) {
  if (!item.isNew || !item.id) return;
  item.isNew = false;
  newCount.value = Math.max(0, newCount.value - 1);
  // before the server's echo of the saved notification arrives, so the bell doesn't take it as new again
  store.markAsRead(item);
  try {
    await markNotificationRead(item.id);
  } catch (error) {
    notification.error((error as Error).message);
    load();
  }
}

async function markAllRead() {
  await store.markAllAsRead();
  await load();
}

const rowClass = (item: ShellNotification) => (item.isNew ? "platform-notifications__row--new" : "");

// an unread row's action; opening the row reads it too
const rowActions = (item: ShellNotification): IActionBuilderResult[] =>
  item.isNew
    ? [
        {
          title: t("PLATFORM.NOTIFICATIONS.MARK_READ"),
          icon: "lucide-check",
          type: "success",
          clickHandler: () => markRead(item),
        },
      ]
    : [];

load();
watch(
  () => pagination.skip,
  () => load(),
);
// a notification pushed while the screen is open: a new one shows up on the first page, an update (a job that ended,
// an index build's progress) wherever it is shown; a burst of them reloads once
const RELOAD_DELAY = 1000;
let reloadTimer: ReturnType<typeof setTimeout> | undefined;
const stopListening = onPushNotification((message) => {
  const shown = notifications.value.some((x) => x.id === message.id);
  if ((pagination.skip && !shown) || reloadTimer) return;
  reloadTimer = setTimeout(() => {
    reloadTimer = undefined;
    load();
  }, RELOAD_DELAY);
});
onBeforeUnmount(() => {
  stopListening();
  clearTimeout(reloadTimer);
});

const toolbar = computed<IBladeToolbar[]>(() => [
  refreshItem(() => load()),
  {
    id: "markAllRead",
    title: t("PLATFORM.NOTIFICATIONS.MARK_ALL_READ"),
    icon: "lucide-check-check",
    disabled: !newCount.value,
    clickHandler: () => markAllRead(),
  },
]);
</script>

<style lang="scss">
/* a phone's card: the title block keeps the dot in its margin and wraps the text */
.vc-data-table-mobile-card__title:has(.platform-notifications__cell) {
  overflow: visible;
  white-space: normal;
}

/* on a card the dot goes in the card's margin, so the text lines up with the date and the other cards */
.vc-data-table-mobile-card__title .platform-notifications__cell {
  padding-left: 0;
}

.vc-data-table-mobile-card__title .platform-notifications__dot {
  left: -12px;
}

.vc-data-table-mobile-card__title .platform-notifications__when {
  color: var(--color-neutral-500);
  display: block;
  font-size: 13px;
  font-weight: 400;
  margin-top: 4px;
}

.platform-notifications {
  /* the dot sits left of the text, so the title, the description and the date share one edge */
  &__cell {
    min-width: 0;
    padding-left: 18px;
    position: relative;
  }

  &__dot {
    left: 0;
    position: absolute;
    top: 6px;
    background: transparent;
    border-radius: 50%;
    display: inline-block;
    height: 8px;
    width: 8px;

    &--new {
      background: var(--color-primary-500);
    }
  }

  &__when {
    display: none;
  }

  &__row--new {
    .platform-notification__title,
    .vc-notification-template__title {
      font-weight: 700;
    }
  }

  /* a module's template (a job's) drawn like the other rows: the Status column shows how it ended and the Date column
     when, so its icon and its time (in the browser's language) are left out, and its text takes the rows' sizes */
  &__cell .vc-notification-template {
    &__icon-container,
    &__time {
      display: none;
    }

    &__title {
      color: var(--color-neutral-900);
      font-size: 14px;
      font-weight: 500;
      line-height: 20px;
    }

    &__content-body,
    &__content-body .vc-hint {
      color: var(--color-neutral-500);
      font-size: 13px;
      line-height: 18px;
      margin: 0;
    }
  }
}

.platform-notification {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;

  &__title {
    color: var(--color-neutral-900);
    font-size: 14px;
    font-weight: 500;
    line-height: 20px;
  }

  &__text {
    color: var(--color-neutral-500);
    font-size: 13px;
    line-height: 18px;
    white-space: normal;
  }
}
</style>
