// How a notification ended (src/shell/notificationStatus.ts), as the bell, the dashboard and My notifications show it.
// Runs on Node's own test runner, which strips the TypeScript types itself: node --test tests/
import assert from "node:assert/strict";
import { test } from "node:test";
import { notificationKind, relativeTime } from "../src/shell/notificationStatus.ts";

const job = { notifyType: "JobProgressPushNotification", title: "SitemapDownloadJobHandler", jobId: "42" };

test("a job reports how it ended in its outcome and its error", () => {
  const finished = "2026-12-14T22:29:36Z";
  assert.equal(notificationKind({ ...job, finished, outcome: "Failed", error: "Value cannot be null" }), "danger");
  assert.equal(notificationKind({ ...job, finished, outcome: "Failed" }), "danger");
  assert.equal(notificationKind({ ...job, finished, error: "Value cannot be null" }), "danger");
  assert.equal(notificationKind({ ...job, finished, outcome: "Canceled" }), "canceled");
  assert.equal(notificationKind({ ...job, finished, outcome: "Succeeded" }), "success");
  assert.equal(notificationKind({ ...job, finished }), "success");
  assert.equal(notificationKind({ ...job, started: "2026-12-14T22:29:30Z" }), "running");
});

test("an index build fails by its errors, and a message without progress is informational", () => {
  const index = { notifyType: "IndexProgressPushNotification", title: "Indexation process" };
  assert.equal(notificationKind({ ...index, finished: "2026-12-14T22:22:00Z", errorCount: 1 }), "danger");
  assert.equal(notificationKind({ ...index, finished: "2026-12-14T22:22:00Z", errors: [] }), "success");
  assert.equal(notificationKind({ notifyType: "SystemMessage", title: "Welcome" }), "info");
});

test("the time is written in the UI's language, not the browser's", () => {
  const now = Date.parse("2026-12-15T10:07:00Z");
  assert.equal(relativeTime("2026-12-15T10:00:00Z", "de", now), "vor 7 Minuten");
  assert.equal(relativeTime("2026-12-15T10:00:00Z", "en", now), "7 minutes ago");
  assert.equal(relativeTime("2026-12-15T08:00:00Z", "pl", now), "2 godziny temu");
  assert.equal(relativeTime(undefined, "de", now), "");
  assert.equal(relativeTime("not a date", "de", now), "");
});
