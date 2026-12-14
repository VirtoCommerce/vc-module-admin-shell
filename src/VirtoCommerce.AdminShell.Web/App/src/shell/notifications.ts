// What the bell, the "Alerts and notifications" widget and the Notifications screen share about a platform notification.
import type { PushNotification } from "@vc-shell/framework";
import { request } from "../api/http";

/** The Notifications screen's route: every notification of the user, newest first (modules/platform/pages/notifications) */
export const NOTIFICATIONS_ROUTE = "/my-notifications";

/** A notification as the platform sends it: job-style ones carry their progress beside the common fields */
export interface ShellNotification extends PushNotification {
  started?: string | Date;
  finished?: string | Date;
  jobId?: string;
  errorCount?: number;
  errors?: unknown[];
}

export type NotificationKind = "danger" | "success" | "running" | "info";

/** Failed (errors), succeeded (a finished job), running (a job not finished yet), else informational */
export function notificationKind(notification: ShellNotification): NotificationKind {
  if (
    notification.errorCount ||
    notification.errors?.length ||
    /error|fail/i.test(`${notification.notifyType} ${notification.title}`)
  ) {
    return "danger";
  }
  if (notification.finished) return "success";
  return notification.started || notification.jobId ? "running" : "info";
}

/** How the bell and the Notifications screen draw a kind: its icon and the colour of the icon's circle */
export const NOTIFICATION_LOOK: Record<NotificationKind, { icon: string; color: string }> = {
  danger: { icon: "lucide-circle-x", color: "var(--danger-500)" },
  success: { icon: "lucide-circle-check", color: "var(--success-500)" },
  running: { icon: "lucide-loader-circle", color: "var(--warning-500)" },
  info: { icon: "lucide-bell", color: "var(--primary-500)" },
};

/** Marks one of the user's notifications read on the server (the platform has only markAllAsRead) */
export const markNotificationRead = (id: string) =>
  request<void>("POST", `/api/admin-shell/notifications/${encodeURIComponent(id)}/read`);
