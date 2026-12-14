<!-- The bell's list: the latest notifications, newest first, each drawn by how it ended (NotificationItem), and "View all"
     to My notifications. As vc-shell's own dropdown, closing it marks them read. -->
<template>
  <div class="as-notifs">
    <div
      v-if="items.length"
      class="as-notifs__list"
    >
      <NotificationItem
        v-for="item in items"
        :key="item.id"
        :notification="item"
      />
    </div>
    <div
      v-else
      class="as-notifs__empty"
    >
      <VcIcon
        icon="lucide-bell-ring"
        size="l"
      />
      {{ $t("COMPONENTS.NOTIFICATION_DROPDOWN.EMPTY") }}
    </div>
    <button
      type="button"
      class="as-notifs__all"
      @click="emit('view-all')"
    >
      {{ $t("SHELL.NAV.VIEW_ALL_NOTIFICATIONS") }}
      <VcIcon
        icon="lucide-arrow-right"
        size="s"
      />
    </button>
  </div>
</template>

<script setup lang="ts">
import { useNotificationStore } from "@vc-shell/framework";
import { VcIcon } from "@vc-shell/framework/ui";
import { computed, onBeforeUnmount } from "vue";
import NotificationItem from "./NotificationItem.vue";
import type { ShellNotification } from "./notifications";

const emit = defineEmits<{ "view-all": [] }>();
const store = useNotificationStore();

const items = computed(() =>
  [...(store.history.value as ShellNotification[])].sort(
    (a, b) => new Date(b.created ?? 0).getTime() - new Date(a.created ?? 0).getTime(),
  ),
);

onBeforeUnmount(() => {
  if (store.hasUnread.value) store.markAllAsRead();
});
</script>
