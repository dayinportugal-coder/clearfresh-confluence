import type {
  FreshnessStatus,
  GlobalFreshnessConfig,
  PageFreshnessRecord,
  ReminderDigest,
  ReminderItem,
} from "./types";
import { classifyFreshnessStatus, diffDaysUtc } from "./freshnessEngine";

/**
 * Determines whether a page should be included in today's reminder run.
 * Rules:
 * - Only DUE_SOON or STALE pages with an assigned owner qualify.
 * - If never reminded, send immediately.
 * - If status escalated from DUE_SOON -> STALE since last reminder, send immediately.
 * - Otherwise respect reminderCooldownDays (and never send twice on the same UTC day).
 */
export function shouldSendReminder(
  record: PageFreshnessRecord,
  status: FreshnessStatus,
  nowIso: string,
  cooldownDays: number
): boolean {
  if (!record.owner) return false;
  if (status !== "DUE_SOON" && status !== "STALE") return false;
  if (!record.lastRemindedAt) return true;

  const daysSinceLastReminder = diffDaysUtc(record.lastRemindedAt, nowIso);
  if (daysSinceLastReminder <= 0) {
    // Already reminded today (or clock skew) -> never duplicate on the same UTC day
    return false;
  }

  // Escalate immediately on a subsequent day when transitioning from DUE_SOON -> STALE
  if (record.lastRemindedStatus === "DUE_SOON" && status === "STALE") {
    return true;
  }

  const effectiveCooldown = Math.max(1, Math.trunc(cooldownDays));
  return daysSinceLastReminder >= effectiveCooldown;
}

export interface ReminderRunPlan {
  digests: ReminderDigest[];
  updatedRecords: PageFreshnessRecord[];
  remindedPageIds: string[];
}

/**
 * Scans all tracked pages, deduplicates reminders per page, and groups actionable
 * items into one digest per page owner.
 */
export function buildDailyReminderDigests(
  records: PageFreshnessRecord[],
  nowIso: string,
  config: Pick<
    GlobalFreshnessConfig,
    "dueSoonWindowDays" | "reminderCooldownDays" | "dailyRemindersEnabled"
  >
): ReminderRunPlan {
  if (!config.dailyRemindersEnabled) {
    return { digests: [], updatedRecords: [], remindedPageIds: [] };
  }

  const byOwner = new Map<
    string,
    { owner: NonNullable<PageFreshnessRecord["owner"]>; items: ReminderItem[] }
  >();
  const updatedRecords: PageFreshnessRecord[] = [];
  const remindedPageIds: string[] = [];

  for (const record of records) {
    const { status, daysRemaining } = classifyFreshnessStatus(
      record,
      nowIso,
      config.dueSoonWindowDays
    );
    if (
      (status !== "DUE_SOON" && status !== "STALE") ||
      !record.owner ||
      !record.nextReviewAt ||
      daysRemaining === null
    ) {
      continue;
    }

    if (!shouldSendReminder(record, status, nowIso, config.reminderCooldownDays)) {
      continue;
    }

    const item: ReminderItem = {
      pageId: record.pageId,
      title: record.title,
      spaceKey: record.spaceKey,
      status,
      nextReviewAt: record.nextReviewAt,
      daysRemaining,
    };

    const existing = byOwner.get(record.owner.accountId);
    if (existing) {
      existing.items.push(item);
    } else {
      byOwner.set(record.owner.accountId, {
        owner: record.owner,
        items: [item],
      });
    }

    remindedPageIds.push(record.pageId);
    updatedRecords.push({
      ...record,
      lastRemindedAt: nowIso,
      lastRemindedStatus: status,
    });
  }

  const digests: ReminderDigest[] = [];
  for (const entry of byOwner.values()) {
    // Most overdue first
    entry.items.sort((a, b) => a.daysRemaining - b.daysRemaining);
    const staleCount = entry.items.filter((i) => i.status === "STALE").length;
    const dueSoonCount = entry.items.filter((i) => i.status === "DUE_SOON").length;

    const lines = entry.items.map((item) => {
      const dueStr = item.nextReviewAt.slice(0, 10);
      const label =
        item.status === "STALE"
          ? `STALE (${Math.abs(item.daysRemaining)}d overdue, due ${dueStr})`
          : `DUE SOON (in ${item.daysRemaining}d, due ${dueStr})`;
      return `- [${item.spaceKey}] ${item.title} — ${label}`;
    });

    const summaryText = [
      `ClearFresh Review Digest for ${entry.owner.displayName} (${nowIso.slice(0, 10)}):`,
      `${staleCount} stale, ${dueSoonCount} due soon.`,
      ...lines,
    ].join("\n");

    digests.push({
      owner: entry.owner,
      generatedAt: nowIso,
      items: entry.items,
      staleCount,
      dueSoonCount,
      summaryText,
    });
  }

  digests.sort((a, b) => b.staleCount - a.staleCount || b.items.length - a.items.length);

  return { digests, updatedRecords, remindedPageIds };
}

/**
 * Formats a concise, polite Confluence footer comment for a single due/stale page.
 */
export function buildPageReminderCommentText(item: ReminderItem, ownerDisplayName: string): string {
  const dueDate = item.nextReviewAt.slice(0, 10);
  if (item.status === "STALE") {
    const overdue = Math.abs(item.daysRemaining);
    return `ClearFresh reminder for ${ownerDisplayName}: this page is overdue for review by ${overdue} day${overdue === 1 ? "" : "s"} (scheduled ${dueDate}). Open ClearFresh in the page byline to confirm the content is still accurate and click "Mark as Reviewed".`;
  }
  return `ClearFresh reminder for ${ownerDisplayName}: this page is due for scheduled review on ${dueDate} (${item.daysRemaining} day${item.daysRemaining === 1 ? "" : "s"} remaining). Open ClearFresh in the page byline when reviewed.`;
}
