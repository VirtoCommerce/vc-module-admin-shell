<!-- One notification in the bell: the template its module registered for the type (defineAppModule({ notifications })),
     which opens its target when clicked, else vc-shell's notification template with an icon and colour for how it ended
     (failed, succeeded, running, informational). The dot marks an unread one. -->
<template>
  <div
    class="as-notif"
    :class="{ 'as-notif--new': notification.isNew }"
  >
    <span
      class="as-notif__dot"
      :aria-label="notification.isNew ? $t('PLATFORM.NOTIFICATIONS.UNREAD') : undefined"
      :role="notification.isNew ? 'img' : undefined"
    />
    <div class="as-notif__body">
      <component
        :is="template"
        v-if="template"
      />
      <NotificationTemplate
        v-else
        :title="notification.title || notification.notifyType || ''"
        :notification="notification"
        :icon="look.icon"
        :color="look.color"
      >
        <span
          v-if="notification.description"
          class="as-notif__text"
          >{{ notification.description }}</span
        >
      </NotificationTemplate>
    </div>
  </div>
</template>

<script setup lang="ts">
import { NotificationContextKey, NotificationTemplate, useNotificationStore } from "@vc-shell/framework";
import { computed, provide } from "vue";
import { NOTIFICATION_LOOK, notificationKind, type ShellNotification } from "./notifications";

const props = defineProps<{ notification: ShellNotification }>();
const store = useNotificationStore();

const template = computed(() => {
  const type = props.notification.notifyType;
  return type ? store.registry.get(type)?.template : undefined;
});
const look = computed(() => NOTIFICATION_LOOK[notificationKind(props.notification)]);

// a module's template reads its notification from this context, as in vc-shell's own bell
provide(
  NotificationContextKey,
  computed(() => props.notification),
);
</script>
