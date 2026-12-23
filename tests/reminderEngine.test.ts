import { describe, expect, it } from "vitest";
import {
  buildDailyReminderDigests,
  buildPageReminderCommentText,
  shouldSendReminder,
} from "../src/core/reminderEngine";
import type { Actor, PageFreshnessRecord } from "../src/core/types";

const ALICE: Actor = { accountId: "acc-alice", displayName: "Alice Martins" };
const BRUNO: Actor = { accountId: "acc-bruno", displayName: "Bruno Silva" };

function rec(overrides: Partial<PageFreshnessRecord>): PageFreshnessRecord {
  return {
    pageId: "100",
    title: "API Auth Guide",
    spaceKey: "ENG",
    spaceId: "sp-eng",
    currentVersion: 2,
    lastUpdatedAt: "2026-09-01T00:00:00Z",
    owner: ALICE,
    reviewIntervalDays: 90,
    lastReviewedAt: "2026-09-01T00:00:00Z",
    lastReviewedBy: ALICE,
    nextReviewAt: "2026-11-30T00:00:00Z",
    reviewHistory: [],
    lastRemindedAt: null,
    lastRemindedStatus: null,
    ...overrides,
  };
}

describe("reminderEngine — deduplication & digest builder", () => {
  const now = "2026-12-23T08:00:00Z";

  it("blocks duplicate reminders on the same day or within cooldown window", () => {
    const remindedToday = rec({
      lastRemindedAt: "2026-12-23T06:00:00Z",
      lastRemindedStatus: "STALE",
    });
    expect(shouldSendReminder(remindedToday, "STALE", now, 7)).toBe(false);

    const reminded3DaysAgo = rec({
      lastRemindedAt: "2026-12-20T08:00:00Z",
      lastRemindedStatus: "STALE",
    });
    expect(shouldSendReminder(reminded3DaysAgo, "STALE", now, 7)).toBe(false);

    const reminded7DaysAgo = rec({
      lastRemindedAt: "2026-12-16T08:00:00Z",
      lastRemindedStatus: "STALE",
    });
    expect(shouldSendReminder(reminded7DaysAgo, "STALE", now, 7)).toBe(true);
  });

  it("escalates immediately on a later day when transitioning from DUE_SOON to STALE", () => {
    const escalated = rec({
      lastRemindedAt: "2026-12-21T08:00:00Z",
      lastRemindedStatus: "DUE_SOON",
    });
    expect(shouldSendReminder(escalated, "STALE", now, 7)).toBe(true);
  });

  it("groups due-soon and stale pages per owner, ignores fresh/unassigned, and updates markers", () => {
    const pages: PageFreshnessRecord[] = [
      rec({ pageId: "p1", title: "Stale Runbook", owner: ALICE, nextReviewAt: "2026-12-01T00:00:00Z" }),
      rec({ pageId: "p2", title: "Due Soon SOP", owner: ALICE, nextReviewAt: "2026-12-28T00:00:00Z" }),
      rec({ pageId: "p3", title: "Fresh Policy", owner: ALICE, nextReviewAt: "2027-03-01T00:00:00Z" }),
      rec({ pageId: "p4", title: "Unassigned Doc", owner: null, nextReviewAt: null }),
      rec({ pageId: "p5", title: "Bruno Stale", owner: BRUNO, nextReviewAt: "2026-12-10T00:00:00Z" }),
      rec({
        pageId: "p6",
        title: "Already Reminded",
        owner: BRUNO,
        nextReviewAt: "2026-12-10T00:00:00Z",
        lastRemindedAt: "2026-12-21T08:00:00Z",
        lastRemindedStatus: "STALE",
      }),
    ];

    const plan = buildDailyReminderDigests(pages, now, {
      dueSoonWindowDays: 14,
      reminderCooldownDays: 7,
      dailyRemindersEnabled: true,
    });

    expect(plan.digests).toHaveLength(2);
    expect(plan.remindedPageIds.sort()).toEqual(["p1", "p2", "p5"]);
    expect(plan.updatedRecords).toHaveLength(3);
    expect(plan.updatedRecords.every((r) => r.lastRemindedAt === now)).toBe(true);

    const aliceDigest = plan.digests.find((d) => d.owner.accountId === ALICE.accountId);
    expect(aliceDigest?.staleCount).toBe(1);
    expect(aliceDigest?.dueSoonCount).toBe(1);
    expect(aliceDigest?.summaryText).toContain("Stale Runbook");
    expect(aliceDigest?.summaryText).toContain("Due Soon SOP");
  });

  it("produces zero digests when dailyRemindersEnabled is false", () => {
    const plan = buildDailyReminderDigests([rec({})], now, {
      dueSoonWindowDays: 14,
      reminderCooldownDays: 7,
      dailyRemindersEnabled: false,
    });
    expect(plan.digests).toHaveLength(0);
  });

  it("formats polite footer reminder comments for stale and due-soon items", () => {
    const staleText = buildPageReminderCommentText(
      {
        pageId: "p1",
        title: "Runbook",
        spaceKey: "ENG",
        status: "STALE",
        nextReviewAt: "2026-12-18T00:00:00Z",
        daysRemaining: -5,
      },
      "Alice Martins"
    );
    expect(staleText).toContain("overdue for review by 5 days");
    expect(staleText).toContain("Mark as Reviewed");

    const dueSoonText = buildPageReminderCommentText(
      {
        pageId: "p2",
        title: "SOP",
        spaceKey: "OPS",
        status: "DUE_SOON",
        nextReviewAt: "2026-12-24T00:00:00Z",
        daysRemaining: 1,
      },
      "Bruno Silva"
    );
    expect(dueSoonText).toContain("1 day remaining");
  });
});
