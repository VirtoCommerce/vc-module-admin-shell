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
      <time
        v-if="when"
        class="as-notif__time"
        >{{ when }}</time
      >
    </div>
  </div>
</template>

<script setup lang="ts">
import { NotificationContextKey, NotificationTemplate } from "@vc-shell/framework";
import { computed, provide } from "vue";
import { useI18n } from "vue-i18n";
import {
  NOTIFICATION_LOOK,
  notificationKind,
  relativeTime,
  useNotificationTemplate,
  type ShellNotification,
} from "./notifications";

const props = defineProps<{ notification: ShellNotification }>();
const { locale } = useI18n({ useScope: "global" });

const template = useNotificationTemplate(() => props.notification);
const look = computed(() => NOTIFICATION_LOOK[notificationKind(props.notification)]);
// in the UI's language: vc-shell's template writes its own time in the browser's, so that one is hidden (_shell.scss)
const when = computed(() => relativeTime(props.notification.created, locale.value));

// a module's template reads its notification from this context, as in vc-shell's own bell
provide(
  NotificationContextKey,
  computed(() => props.notification),
);
</script>
