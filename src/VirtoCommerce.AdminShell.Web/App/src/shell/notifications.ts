// What the bell, the "Alerts and notifications" widget and My notifications share about a platform notification.
import { ModulesReadyKey, useNotificationStore, type PushNotification } from "@vc-shell/framework";
import { computed, inject, ref } from "vue";
import { request } from "../api/http";
import type { NotificationOutcomeFields } from "./notificationStatus";

export { NOTIFICATION_LOOK, notificationKind, relativeTime, type NotificationKind } from "./notificationStatus";

/** My notifications' route: every notification of the user, newest first (modules/platform/pages/notifications) */
export const NOTIFICATIONS_ROUTE = "/my-notifications";

/** A notification as the platform sends it: job and index ones carry their progress beside the common fields */
export interface ShellNotification extends PushNotification, Omit<NotificationOutcomeFields, "title" | "notifyType"> {}

/** Marks one of the user's notifications read on the server (the platform has only markAllAsRead) */
export const markNotificationRead = (id: string) =>
  request<void>("POST", `/api/admin-shell/notifications/${encodeURIComponent(id)}/read`);

/**
 * The template a module registered for the notification's type (defineAppModule({ notifications })). The registry is
 * not reactive and the modules register their types only once they have loaded, so it is looked up again then: a list
 * opened by URL or reloaded renders before that. Call from a component's setup.
 */
export function useNotificationTemplate(notification: () => ShellNotification) {
  const store = useNotificationStore();
  const modulesReady = inject(ModulesReadyKey, ref(true));
  return computed(() => {
    if (!modulesReady.value) return undefined;
    const type = notification().notifyType;
    return type ? store.registry.get(type)?.template : undefined;
  });
}

type PushListener = (message: ShellNotification) => void;
const listeners = new Set<PushListener>();
let listening = false;

/**
 * Calls `listener` with every notification the platform pushes, index progress and updates of a known one included:
 * vc-shell's store keeps no index progress, and an update changes its lists only in place. Returns the unsubscribe.
 */
export function onPushNotification(listener: PushListener): () => void {
  if (!listening) {
    const store = useNotificationStore();
    const ingest = store.ingest.bind(store);
    // vc-shell's SignalR plugin hands each message to the store's ingest, which it looks up at the time of the call
    store.ingest = (message, options) => {
      ingest(message, options);
      for (const each of [...listeners]) each(message as ShellNotification);
    };
    listening = true;
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
