<!-- A notification as the bell shows it: the template its module registered for the type (defineAppModule({ notifications })),
     which opens the notification's target when clicked (a job's screen, an export's file), else its title and description -->
<template>
  <component
    :is="template"
    v-if="template"
  />
  <div
    v-else
    class="platform-notification"
  >
    <div class="platform-notification__title">{{ notification.title || notification.notifyType }}</div>
    <div
      v-if="notification.description"
      class="platform-notification__text"
    >
      {{ notification.description }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { NotificationContextKey } from "@vc-shell/framework";
import { computed, provide } from "vue";
import { useNotificationTemplate, type ShellNotification } from "../../../../shell/notifications";

const props = defineProps<{ notification: ShellNotification }>();

const template = useNotificationTemplate(() => props.notification);

// a module's template reads its notification from this context, as in the bell
provide(
  NotificationContextKey,
  computed(() => props.notification),
);
</script>
