import { describe, expect, it } from "vitest";
import {
  addDaysUtc,
  assignPageOwner,
  calculateNextReviewDate,
  classifyFreshnessStatus,
  computeSpaceHealth,
  createInitialPageRecord,
  diffDaysUtc,
  filterFreshnessRecords,
  markPageReviewed,
} from "../src/core/freshnessEngine";
import type { Actor, PageFreshnessRecord } from "../src/core/types";

const ALICE: Actor = { accountId: "acc-alice", displayName: "Alice Martins" };
const BRUNO: Actor = { accountId: "acc-bruno", displayName: "Bruno Silva" };

function makeRecord(overrides: Partial<PageFreshnessRecord> = {}): PageFreshnessRecord {
  return {
    pageId: "1001",
    title: "Production Incident Runbook",
    spaceKey: "ENG",
    spaceId: "sp-eng",
    currentVersion: 4,
    lastUpdatedAt: "2026-10-01T10:00:00.000Z",
    owner: ALICE,
    reviewIntervalDays: 90,
    lastReviewedAt: "2026-10-01T00:00:00.000Z",
    lastReviewedBy: ALICE,
    nextReviewAt: "2026-12-30T00:00:00.000Z",
    reviewHistory: [],
    lastRemindedAt: null,
    lastRemindedStatus: null,
    ...overrides,
  };
}

describe("freshnessEngine — UTC date & leap-year math", () => {
  it("handles leap year 2024-02-29 + 365 days -> 2025-02-28", () => {
    expect(addDaysUtc("2024-02-29T18:30:00.000Z", 365)).toBe("2025-02-28T00:00:00.000Z");
  });

  it("handles crossing into leap day 2028-02-29", () => {
    expect(addDaysUtc("2028-02-01T00:00:00.000Z", 28)).toBe("2028-02-29T00:00:00.000Z");
    expect(addDaysUtc("2028-02-01T00:00:00.000Z", 29)).toBe("2028-03-01T00:00:00.000Z");
  });

  it("handles year boundary rollover cleanly", () => {
    expect(calculateNextReviewDate("2026-12-15T23:59:59.000Z", 30)).toBe(
      "2027-01-14T00:00:00.000Z"
    );
  });

  it("normalizes non-UTC timezone offsets consistently to UTC day boundaries", () => {
    // 2026-12-23T01:00:00+09:00 is 2026-12-22T16:00:00Z -> UTC day 2026-12-22
    expect(diffDaysUtc("2026-12-23T01:00:00+09:00", "2026-12-25T00:00:00Z")).toBe(3);
  });

  it("rejects out-of-range intervals and invalid dates", () => {
    expect(() => calculateNextReviewDate("2026-12-23T00:00:00Z", 0)).toThrow();
    expect(() => calculateNextReviewDate("2026-12-23T00:00:00Z", 5000)).toThrow();
    expect(() => addDaysUtc("not-a-date", 30)).toThrow();
  });
});

describe("freshnessEngine — status classification & transitions", () => {
  it("classifies unassigned when owner or interval is missing", () => {
    const noOwner = makeRecord({ owner: null });
    expect(classifyFreshnessStatus(noOwner, "2026-12-23T00:00:00Z", 14)).toEqual({
      status: "UNASSIGNED",
      daysRemaining: null,
    });

    const noInterval = makeRecord({ reviewIntervalDays: null, nextReviewAt: null });
    expect(classifyFreshnessStatus(noInterval, "2026-12-23T00:00:00Z", 14)).toEqual({
      status: "UNASSIGNED",
      daysRemaining: null,
    });
  });

  it("transitions FRESH -> DUE_SOON -> STALE -> FRESH on Mark as Reviewed", () => {
    const rec = makeRecord({
      lastReviewedAt: "2026-10-01T00:00:00.000Z",
      nextReviewAt: "2026-12-30T00:00:00.000Z",
      reviewIntervalDays: 90,
    });

    // 20 days remaining (> 14) -> FRESH
    expect(classifyFreshnessStatus(rec, "2026-12-10T12:00:00Z", 14)).toEqual({
      status: "FRESH",
      daysRemaining: 20,
    });

    // 14 days remaining (== window) -> DUE_SOON
    expect(classifyFreshnessStatus(rec, "2026-12-16T12:00:00Z", 14)).toEqual({
      status: "DUE_SOON",
      daysRemaining: 14,
    });

    // Due today (0 days remaining) -> DUE_SOON
    expect(classifyFreshnessStatus(rec, "2026-12-30T12:00:00Z", 14)).toEqual({
      status: "DUE_SOON",
      daysRemaining: 0,
    });

    // 1 day past due -> STALE
    expect(classifyFreshnessStatus(rec, "2026-12-31T08:00:00Z", 14)).toEqual({
      status: "STALE",
      daysRemaining: -1,
    });

    // Mark as Reviewed resets schedule, clears reminders, records history
    const staleWithReminder = {
      ...rec,
      lastRemindedAt: "2026-12-31T06:00:00Z",
      lastRemindedStatus: "STALE" as const,
    };
    const reviewed = markPageReviewed(staleWithReminder, BRUNO, "2027-01-02T09:30:00Z", {
      note: "Verified all runbook links",
    });

    expect(reviewed.lastReviewedAt).toBe("2027-01-02T09:30:00Z");
    expect(reviewed.lastReviewedBy).toEqual(BRUNO);
    expect(reviewed.nextReviewAt).toBe("2027-04-02T00:00:00.000Z");
    expect(reviewed.lastRemindedAt).toBeNull();
    expect(reviewed.lastRemindedStatus).toBeNull();
    expect(reviewed.reviewHistory).toHaveLength(1);
    expect(reviewed.reviewHistory[0].note).toBe("Verified all runbook links");
    expect(classifyFreshnessStatus(reviewed, "2027-01-02T10:00:00Z", 14)).toEqual({
      status: "FRESH",
      daysRemaining: 90,
    });
  });

  it("assignPageOwner initializes schedule for previously unassigned page", () => {
    const initial = createInitialPageRecord({
      pageId: "2001",
      title: "Onboarding Checklist",
      spaceKey: "OPS",
      spaceId: "sp-ops",
      currentVersion: 1,
      lastUpdatedAt: "2026-12-01T00:00:00Z",
    });
    expect(classifyFreshnessStatus(initial, "2026-12-23T00:00:00Z").status).toBe("UNASSIGNED");

    const assigned = assignPageOwner(initial, ALICE, 30, "2026-12-23T09:00:00Z");
    expect(assigned.owner).toEqual(ALICE);
    expect(assigned.nextReviewAt).toBe("2027-01-22T00:00:00.000Z");
    expect(classifyFreshnessStatus(assigned, "2026-12-23T09:00:00Z").status).toBe("FRESH");
  });
});

describe("freshnessEngine — space health score & filtering", () => {
  const now = "2026-12-23T10:00:00Z";
  const records: PageFreshnessRecord[] = [
    makeRecord({ pageId: "1", title: "Fresh A", nextReviewAt: "2027-03-01T00:00:00Z" }),
    makeRecord({ pageId: "2", title: "Fresh B", nextReviewAt: "2027-02-01T00:00:00Z" }),
    makeRecord({ pageId: "3", title: "Due Soon", nextReviewAt: "2026-12-28T00:00:00Z", owner: BRUNO }),
    makeRecord({ pageId: "4", title: "Stale 10d", nextReviewAt: "2026-12-13T00:00:00Z" }),
    makeRecord({ pageId: "5", title: "Stale 30d", nextReviewAt: "2026-11-23T00:00:00Z", owner: BRUNO }),
    makeRecord({ pageId: "6", title: "No Owner", owner: null, nextReviewAt: null }),
  ];

  it("computes accurate space health counts, percentage and average overdue days", () => {
    const health = computeSpaceHealth(records, now, 14);
    expect(health).toEqual({
      total: 6,
      fresh: 2,
      dueSoon: 1,
      stale: 2,
      unassigned: 1,
      assignedTotal: 5,
      healthScorePct: 33, // 2/6 = 33.33 -> 33%
      averageDaysOverdue: 20, // (10 + 30) / 2
    });
  });

  it("returns 100% health score for an empty space", () => {
    const health = computeSpaceHealth([], now, 14);
    expect(health.healthScorePct).toBe(100);
    expect(health.total).toBe(0);
  });

  it("sorts by urgency (most overdue STALE first) and filters by status, owner and search", () => {
    const allSorted = filterFreshnessRecords(records, {}, now, 14);
    expect(allSorted.map((r) => r.record.pageId)).toEqual(["5", "4", "3", "6", "2", "1"]);

    const brunoOnly = filterFreshnessRecords(
      records,
      { ownerAccountId: BRUNO.accountId },
      now,
      14
    );
    expect(brunoOnly.map((r) => r.record.pageId)).toEqual(["5", "3"]);

    const unassignedOnly = filterFreshnessRecords(
      records,
      { ownerAccountId: "UNASSIGNED" },
      now,
      14
    );
    expect(unassignedOnly.map((r) => r.record.pageId)).toEqual(["6"]);

    const searchMatch = filterFreshnessRecords(records, { search: "stale 10d" }, now, 14);
    expect(searchMatch).toHaveLength(1);
    expect(searchMatch[0].record.pageId).toBe("4");
  });
});
