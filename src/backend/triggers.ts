import { createInitialPageRecord } from "../core/freshnessEngine";
import {
  buildDailyReminderDigests,
  buildPageReminderCommentText,
} from "../core/reminderEngine";
import type { ReminderLogEntry } from "../core/types";
import {
  appendReminderLog,
  getAllPageRecords,
  getGlobalConfig,
  getPageRecord,
  getSpaceConfig,
  saveManyPageRecords,
  savePageRecord,
} from "./storage";
import { getPageMetadata, postFooterReminderComment } from "./confluenceClient";

interface PageUpdatedEvent {
  content?: {
    id?: string;
    title?: string;
    version?: { number?: number };
    space?: { id?: string; key?: string };
  };
}

export async function onPageUpdated(event: PageUpdatedEvent): Promise<void> {
  const pageId = event.content?.id ? String(event.content.id) : "";
  if (!pageId) return;

  const existing = await getPageRecord(pageId);
  const meta = await getPageMetadata(pageId);
  const nowIso = new Date().toISOString();

  const title = event.content?.title ?? meta?.title ?? existing?.title ?? `Page ${pageId}`;
  const spaceKey = event.content?.space?.key ?? meta?.spaceKey ?? existing?.spaceKey ?? "UNKNOWN";
  const spaceId = event.content?.space?.id ?? meta?.spaceId ?? existing?.spaceId ?? "";
  const version =
    event.content?.version?.number ?? meta?.version ?? (existing?.currentVersion ?? 0) + 1;

  if (existing) {
    await savePageRecord({
      ...existing,
      title,
      spaceKey,
      spaceId,
      currentVersion: version,
      lastUpdatedAt: nowIso,
    });
    return;
  }

  const spaceConfig = await getSpaceConfig(spaceKey);
  if (spaceConfig?.autoTrackNewPages) {
    const initial = createInitialPageRecord({
      pageId,
      title,
      spaceKey,
      spaceId,
      currentVersion: version,
      lastUpdatedAt: nowIso,
    });
    await savePageRecord(initial);
  }
}

export async function onDailyReminderCheck(): Promise<void> {
  const nowIso = new Date().toISOString();
  const [config, allRecords] = await Promise.all([
    getGlobalConfig(),
    getAllPageRecords(),
  ]);

  if (!config.dailyRemindersEnabled || allRecords.length === 0) {
    return;
  }

  const plan = buildDailyReminderDigests(allRecords, nowIso, config);
  if (plan.digests.length === 0) {
    return;
  }

  const logEntries: ReminderLogEntry[] = [];

  for (const digest of plan.digests) {
    let commentPostedCount = 0;
    if (config.postCommentReminders) {
      for (const item of digest.items) {
        const text = buildPageReminderCommentText(item, digest.owner.displayName);
        const posted = await postFooterReminderComment(item.pageId, text);
        if (posted) commentPostedCount += 1;
      }
    }

    logEntries.push({
      id: `rem-${nowIso.slice(0, 10)}-${digest.owner.accountId}`,
      sentAt: nowIso,
      ownerAccountId: digest.owner.accountId,
      ownerDisplayName: digest.owner.displayName,
      pageIds: digest.items.map((i) => i.pageId),
      staleCount: digest.staleCount,
      dueSoonCount: digest.dueSoonCount,
      commentPostedCount,
    });
  }

  await Promise.all([
    saveManyPageRecords(plan.updatedRecords),
    appendReminderLog(logEntries),
  ]);
}
