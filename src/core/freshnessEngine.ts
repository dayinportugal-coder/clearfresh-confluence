import type {
  Actor,
  EvaluatedPageRecord,
  FreshnessFilter,
  FreshnessStatus,
  GlobalFreshnessConfig,
  PageFreshnessRecord,
  SpaceHealthSummary,
} from "./types";

const MS_PER_DAY = 86_400_000;
const MAX_REVIEW_HISTORY = 50;

export function createDefaultGlobalConfig(nowIso: string): GlobalFreshnessConfig {
  return {
    defaultReviewIntervalDays: 90,
    dueSoonWindowDays: 14,
    reminderCooldownDays: 7,
    dailyRemindersEnabled: true,
    postCommentReminders: false,
    updatedAt: nowIso,
  };
}

/**
 * Normalizes any valid ISO timestamp or YYYY-MM-DD string to UTC midnight (ms since epoch).
 */
export function toUtcDayStartMs(isoOrDate: string): number {
  const parsed = Date.parse(isoOrDate);
  if (Number.isNaN(parsed)) {
    throw new Error(`Invalid ISO date string: ${isoOrDate}`);
  }
  const d = new Date(parsed);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/**
 * Adds a whole number of calendar days in UTC, preserving UTC midnight date semantics
 * and handling leap years (e.g. 2024-02-29 + 365 days = 2025-02-28) without DST drift.
 */
export function addDaysUtc(isoOrDate: string, days: number): string {
  if (!Number.isFinite(days)) {
    throw new Error(`Invalid days offset: ${days}`);
  }
  const wholeDays = Math.trunc(days);
  const startMs = toUtcDayStartMs(isoOrDate);
  const target = new Date(startMs + wholeDays * MS_PER_DAY);
  return target.toISOString();
}

/**
 * Returns whole calendar day difference (toDate - fromDate) in UTC.
 * Positive when toDate is in the future relative to fromDate, negative when overdue.
 */
export function diffDaysUtc(fromIso: string, toIso: string): number {
  const fromMs = toUtcDayStartMs(fromIso);
  const toMs = toUtcDayStartMs(toIso);
  return Math.round((toMs - fromMs) / MS_PER_DAY);
}

/**
 * Computes the next review due date from the baseline review timestamp and interval.
 */
export function calculateNextReviewDate(
  lastReviewedAt: string,
  intervalDays: number
): string {
  if (!Number.isFinite(intervalDays) || intervalDays < 1 || intervalDays > 3650) {
    throw new Error("Review interval must be between 1 and 3650 days.");
  }
  return addDaysUtc(lastReviewedAt, Math.trunc(intervalDays));
}

/**
 * Classifies a page's freshness status at a given UTC timestamp.
 */
export function classifyFreshnessStatus(
  record: Pick<PageFreshnessRecord, "owner" | "reviewIntervalDays" | "nextReviewAt">,
  nowIso: string,
  dueSoonWindowDays = 14
): { status: FreshnessStatus; daysRemaining: number | null } {
  if (!record.owner || !record.reviewIntervalDays || !record.nextReviewAt) {
    return { status: "UNASSIGNED", daysRemaining: null };
  }
  const safeWindow = Math.max(0, Math.trunc(dueSoonWindowDays));
  const daysRemaining = diffDaysUtc(nowIso, record.nextReviewAt);
  if (daysRemaining < 0) {
    return { status: "STALE", daysRemaining };
  }
  if (daysRemaining <= safeWindow) {
    return { status: "DUE_SOON", daysRemaining };
  }
  return { status: "FRESH", daysRemaining };
}

export function evaluatePageRecord(
  record: PageFreshnessRecord,
  nowIso: string,
  dueSoonWindowDays = 14
): EvaluatedPageRecord {
  const { status, daysRemaining } = classifyFreshnessStatus(
    record,
    nowIso,
    dueSoonWindowDays
  );
  return { record, status, daysRemaining };
}

export function createInitialPageRecord(input: {
  pageId: string;
  title: string;
  spaceKey: string;
  spaceId: string;
  currentVersion: number;
  lastUpdatedAt: string;
  owner?: Actor | null;
  reviewIntervalDays?: number | null;
}): PageFreshnessRecord {
  const owner = input.owner ?? null;
  const interval = input.reviewIntervalDays ?? null;
  const hasSchedule = Boolean(owner && interval && interval >= 1);
  const lastReviewedAt = hasSchedule ? input.lastUpdatedAt : null;
  const nextReviewAt =
    hasSchedule && lastReviewedAt && interval
      ? calculateNextReviewDate(lastReviewedAt, interval)
      : null;

  return {
    pageId: input.pageId,
    title: input.title,
    spaceKey: input.spaceKey,
    spaceId: input.spaceId,
    currentVersion: input.currentVersion,
    lastUpdatedAt: input.lastUpdatedAt,
    owner,
    reviewIntervalDays: interval,
    lastReviewedAt,
    lastReviewedBy: hasSchedule ? owner : null,
    nextReviewAt,
    reviewHistory: [],
    lastRemindedAt: null,
    lastRemindedStatus: null,
  };
}

/**
 * Assigns or updates the page owner and review interval.
 * If the page was never reviewed before, uses nowIso as the baseline so the schedule starts cleanly.
 */
export function assignPageOwner(
  record: PageFreshnessRecord,
  owner: Actor | null,
  intervalDays: number | null,
  nowIso: string
): PageFreshnessRecord {
  if (!owner || !intervalDays) {
    return {
      ...record,
      owner,
      reviewIntervalDays: intervalDays,
      nextReviewAt: null,
      lastRemindedAt: null,
      lastRemindedStatus: null,
    };
  }
  const baseline = record.lastReviewedAt ?? nowIso;
  const nextReviewAt = calculateNextReviewDate(baseline, intervalDays);
  return {
    ...record,
    owner,
    reviewIntervalDays: Math.trunc(intervalDays),
    lastReviewedAt: baseline,
    nextReviewAt,
  };
}

/**
 * Marks a page as reviewed, resets its review schedule to now + intervalDays,
 * clears reminder deduplication markers for the new cycle, and appends to review history.
 */
export function markPageReviewed(
  record: PageFreshnessRecord,
  actor: Actor,
  nowIso: string,
  options?: {
    note?: string;
    fallbackIntervalDays?: number;
  }
): PageFreshnessRecord {
  const intervalDays =
    record.reviewIntervalDays ?? options?.fallbackIntervalDays ?? 90;
  const owner = record.owner ?? actor;
  const nextReviewAt = calculateNextReviewDate(nowIso, intervalDays);
  const trimmedNote = options?.note?.trim();

  const historyEntry = {
    reviewedAt: nowIso,
    reviewedBy: actor,
    pageVersion: record.currentVersion,
    ...(trimmedNote ? { note: trimmedNote } : {}),
  };

  return {
    ...record,
    owner,
    reviewIntervalDays: intervalDays,
    lastReviewedAt: nowIso,
    lastReviewedBy: actor,
    nextReviewAt,
    reviewHistory: [historyEntry, ...record.reviewHistory].slice(0, MAX_REVIEW_HISTORY),
    lastRemindedAt: null,
    lastRemindedStatus: null,
  };
}

/**
 * Computes space-level health metrics.
 * Health score is the percentage of tracked pages that are Fresh or Due Soon (not Stale and not Unassigned),
 * weighted cleanly: Fresh = 100%, Due Soon = 50%, Stale = 0%, Unassigned = 0%.
 * Wait — standard Confluence freshness score is Fresh / Total tracked pages * 100 (or 100% when empty).
 * Let's keep it transparent and exact: healthScorePct = Math.round((fresh / total) * 100) for total > 0, else 100.
 */
export function computeSpaceHealth(
  records: PageFreshnessRecord[],
  nowIso: string,
  dueSoonWindowDays = 14
): SpaceHealthSummary {
  let fresh = 0;
  let dueSoon = 0;
  let stale = 0;
  let unassigned = 0;
  let totalOverdueDays = 0;

  for (const record of records) {
    const { status, daysRemaining } = classifyFreshnessStatus(
      record,
      nowIso,
      dueSoonWindowDays
    );
    switch (status) {
      case "FRESH":
        fresh += 1;
        break;
      case "DUE_SOON":
        dueSoon += 1;
        break;
      case "STALE":
        stale += 1;
        if (daysRemaining !== null && daysRemaining < 0) {
          totalOverdueDays += Math.abs(daysRemaining);
        }
        break;
      case "UNASSIGNED":
        unassigned += 1;
        break;
    }
  }

  const total = records.length;
  const assignedTotal = total - unassigned;
  const healthScorePct = total === 0 ? 100 : Math.round((fresh / total) * 100);
  const averageDaysOverdue =
    stale === 0 ? 0 : Math.round((totalOverdueDays / stale) * 10) / 10;

  return {
    total,
    fresh,
    dueSoon,
    stale,
    unassigned,
    assignedTotal,
    healthScorePct,
    averageDaysOverdue,
  };
}

const STATUS_PRIORITY: Record<FreshnessStatus, number> = {
  STALE: 0,
  DUE_SOON: 1,
  UNASSIGNED: 2,
  FRESH: 3,
};

/**
 * Filters and sorts page freshness records by urgency:
 * STALE (most overdue first) -> DUE_SOON (soonest first) -> UNASSIGNED (title) -> FRESH (soonest first).
 */
export function filterFreshnessRecords(
  records: PageFreshnessRecord[],
  filter: FreshnessFilter,
  nowIso: string,
  dueSoonWindowDays = 14
): EvaluatedPageRecord[] {
  const searchLower = filter.search?.trim().toLowerCase() ?? "";

  const evaluated = records
    .map((record) => evaluatePageRecord(record, nowIso, dueSoonWindowDays))
    .filter(({ record, status }) => {
      if (filter.status && filter.status !== "ALL" && status !== filter.status) {
        return false;
      }
      if (filter.spaceKey && filter.spaceKey !== "ALL" && record.spaceKey !== filter.spaceKey) {
        return false;
      }
      if (filter.ownerAccountId && filter.ownerAccountId !== "ALL") {
        if (filter.ownerAccountId === "UNASSIGNED") {
          if (record.owner !== null) return false;
        } else if (record.owner?.accountId !== filter.ownerAccountId) {
          return false;
        }
      }
      if (searchLower) {
        const hay = `${record.title} ${record.spaceKey} ${record.owner?.displayName ?? ""}`.toLowerCase();
        if (!hay.includes(searchLower)) return false;
      }
      return true;
    });

  evaluated.sort((a, b) => {
    const pDiff = STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status];
    if (pDiff !== 0) return pDiff;
    if (a.daysRemaining !== null && b.daysRemaining !== null) {
      if (a.daysRemaining !== b.daysRemaining) {
        return a.daysRemaining - b.daysRemaining;
      }
    }
    return a.record.title.localeCompare(b.record.title);
  });

  return evaluated;
}
