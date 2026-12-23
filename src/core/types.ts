export type FreshnessStatus = "FRESH" | "DUE_SOON" | "STALE" | "UNASSIGNED";

export const STANDARD_REVIEW_INTERVALS = [30, 60, 90, 180, 365] as const;

export interface Actor {
  accountId: string;
  displayName: string;
}

export interface ReviewHistoryEntry {
  reviewedAt: string;
  reviewedBy: Actor;
  pageVersion: number;
  note?: string;
}

export interface PageFreshnessRecord {
  pageId: string;
  title: string;
  spaceKey: string;
  spaceId: string;
  currentVersion: number;
  lastUpdatedAt: string;
  owner: Actor | null;
  reviewIntervalDays: number | null;
  lastReviewedAt: string | null;
  lastReviewedBy: Actor | null;
  nextReviewAt: string | null;
  reviewHistory: ReviewHistoryEntry[];
  lastRemindedAt: string | null;
  lastRemindedStatus: FreshnessStatus | null;
}

export interface SpaceFreshnessConfig {
  spaceKey: string;
  spaceId: string;
  spaceName: string;
  defaultReviewIntervalDays: number;
  dueSoonWindowDays: number;
  autoTrackNewPages: boolean;
  postCommentReminders: boolean;
}

export interface GlobalFreshnessConfig {
  defaultReviewIntervalDays: number;
  dueSoonWindowDays: number;
  reminderCooldownDays: number;
  dailyRemindersEnabled: boolean;
  postCommentReminders: boolean;
  updatedAt: string;
}

export interface EvaluatedPageRecord {
  record: PageFreshnessRecord;
  status: FreshnessStatus;
  daysRemaining: number | null;
}

export interface SpaceHealthSummary {
  total: number;
  fresh: number;
  dueSoon: number;
  stale: number;
  unassigned: number;
  assignedTotal: number;
  healthScorePct: number;
  averageDaysOverdue: number;
}

export interface FreshnessFilter {
  status?: FreshnessStatus | "ALL";
  ownerAccountId?: string;
  spaceKey?: string;
  search?: string;
}

export interface ReminderItem {
  pageId: string;
  title: string;
  spaceKey: string;
  status: "DUE_SOON" | "STALE";
  nextReviewAt: string;
  daysRemaining: number;
}

export interface ReminderDigest {
  owner: Actor;
  generatedAt: string;
  items: ReminderItem[];
  staleCount: number;
  dueSoonCount: number;
  summaryText: string;
}

export interface ReminderLogEntry {
  id: string;
  sentAt: string;
  ownerAccountId: string;
  ownerDisplayName: string;
  pageIds: string[];
  staleCount: number;
  dueSoonCount: number;
  commentPostedCount: number;
}

export interface ConfluenceSpaceSummary {
  id: string;
  key: string;
  name: string;
}
