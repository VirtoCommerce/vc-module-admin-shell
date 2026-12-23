// How a platform notification ended, as the bell, the "Alerts and notifications" widget and My notifications show it.
// No runtime imports, so Node's test runner loads it as it is (tests/notificationStatus.test.mts).

/** The fields that tell how a notification ended, beside the common ones every notification has */
export interface NotificationOutcomeFields {
  notifyType?: string;
  title?: string;
  started?: string | Date;
  finished?: string | Date;
  jobId?: string;
  /** A background job's result once it ended: Succeeded, Failed or Canceled (JobProgressPushNotification) */
  outcome?: string;
  /** A background job's error */
  error?: string;
  /** An index or import's errors (IndexProgressPushNotification and the like) */
  errorCount?: number;
  errors?: unknown[];
}

export type NotificationKind = "danger" | "canceled" | "success" | "running" | "info";

/** Failed, canceled, succeeded (a finished job), running (a job not finished yet), else informational */
export function notificationKind(notification: NotificationOutcomeFields): NotificationKind {
  const outcome = notification.outcome?.toLowerCase();
  if (
    outcome === "failed" ||
    notification.error ||
    notification.errorCount ||
    notification.errors?.length ||
    /error|fail/i.test(`${notification.notifyType} ${notification.title}`)
  ) {
    return "danger";
  }
  if (outcome === "canceled" || outcome === "cancelled") return "canceled";
  if (outcome === "succeeded" || notification.finished) return "success";
  return notification.started || notification.jobId ? "running" : "info";
}

/** How the bell and My notifications draw a kind: its icon and the colour of the icon's circle */
export const NOTIFICATION_LOOK: Record<NotificationKind, { icon: string; color: string }> = {
  danger: { icon: "lucide-circle-x", color: "var(--danger-500)" },
  canceled: { icon: "lucide-circle-slash", color: "var(--warning-500)" },
  success: { icon: "lucide-circle-check", color: "var(--success-500)" },
  running: { icon: "lucide-loader-circle", color: "var(--primary-500)" },
  info: { icon: "lucide-bell", color: "var(--primary-500)" },
};

const MINUTE = 60;
const HOUR = 3600;
const DAY = 86400;

/**
 * "7 minutes ago" in the UI's language (vc-shell's notification template uses the browser's instead), and past a day
 * the date and time in the same language
 */
export function relativeTime(value: string | Date | undefined, locale: string, now = Date.now()): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const seconds = Math.round((now - date.getTime()) / 1000);
  const distance = Math.abs(seconds);
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (distance < MINUTE) return format.format(-seconds, "second");
  if (distance < HOUR) return format.format(-Math.round(seconds / MINUTE), "minute");
  if (distance < DAY) return format.format(-Math.round(seconds / HOUR), "hour");
  return new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" }).format(date);
}
