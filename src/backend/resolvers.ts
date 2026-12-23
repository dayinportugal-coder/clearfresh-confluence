import Resolver from "@forge/resolver";
import {
  assignPageOwner,
  classifyFreshnessStatus,
  computeSpaceHealth,
  createInitialPageRecord,
  filterFreshnessRecords,
  markPageReviewed,
} from "../core/freshnessEngine";
import { buildDailyReminderDigests } from "../core/reminderEngine";
import { exportFreshnessAuditCsv } from "../core/csvExport";
import type { FreshnessStatus, GlobalFreshnessConfig, SpaceFreshnessConfig } from "../core/types";
import {
  getAllPageRecords,
  getGlobalConfig,
  getPageRecord,
  getReminderLog,
  getSpaceConfig,
  saveGlobalConfig,
  saveManyPageRecords,
  savePageRecord,
  saveSpaceConfig,
} from "./storage";
import { getCurrentUser, getPageMetadata, listSpaces } from "./confluenceClient";

const resolver = new Resolver();

async function ensurePageRecord(pageId: string) {
  let record = await getPageRecord(pageId);
  if (!record) {
    const meta = await getPageMetadata(pageId);
    const nowIso = new Date().toISOString();
    record = createInitialPageRecord({
      pageId,
      title: meta?.title ?? `Page ${pageId}`,
      spaceKey: meta?.spaceKey ?? "UNKNOWN",
      spaceId: meta?.spaceId ?? "",
      currentVersion: meta?.version ?? 1,
      lastUpdatedAt: meta?.lastUpdatedAt ?? nowIso,
    });
    await savePageRecord(record);
  }
  return record;
}

resolver.define("getPageFreshness", async ({ payload }) => {
  const pageId = String((payload as { pageId?: string })?.pageId ?? "");
  if (!pageId) return { ok: false, error: "Missing pageId." };

  const [record, globalConfig, actor] = await Promise.all([
    ensurePageRecord(pageId),
    getGlobalConfig(),
    getCurrentUser(),
  ]);
  const spaceConfig = await getSpaceConfig(record.spaceKey);
  const dueSoonWindowDays =
    spaceConfig?.dueSoonWindowDays ?? globalConfig.dueSoonWindowDays;
  const nowIso = new Date().toISOString();
  const { status, daysRemaining } = classifyFreshnessStatus(
    record,
    nowIso,
    dueSoonWindowDays
  );

  return {
    ok: true,
    record,
    status,
    daysRemaining,
    actor,
    defaultIntervalDays:
      spaceConfig?.defaultReviewIntervalDays ?? globalConfig.defaultReviewIntervalDays,
    dueSoonWindowDays,
  };
});

resolver.define("markAsReviewed", async ({ payload }) => {
  const { pageId, note } = (payload ?? {}) as { pageId?: string; note?: string };
  if (!pageId) return { ok: false, error: "Missing pageId." };

  const [record, globalConfig, actor] = await Promise.all([
    ensurePageRecord(pageId),
    getGlobalConfig(),
    getCurrentUser(),
  ]);
  const spaceConfig = await getSpaceConfig(record.spaceKey);
  const fallbackIntervalDays =
    spaceConfig?.defaultReviewIntervalDays ?? globalConfig.defaultReviewIntervalDays;
  const nowIso = new Date().toISOString();

  const updated = markPageReviewed(record, actor, nowIso, {
    note,
    fallbackIntervalDays,
  });
  await savePageRecord(updated);

  return { ok: true, record: updated };
});

resolver.define("updatePageOwnership", async ({ payload }) => {
  const { pageId, ownerAccountId, ownerDisplayName, reviewIntervalDays } = (payload ??
    {}) as {
    pageId?: string;
    ownerAccountId?: string;
    ownerDisplayName?: string;
    reviewIntervalDays?: number | null;
  };
  if (!pageId) return { ok: false, error: "Missing pageId." };

  const record = await ensurePageRecord(pageId);
  const nowIso = new Date().toISOString();
  const owner =
    ownerAccountId && ownerDisplayName
      ? { accountId: ownerAccountId.trim(), displayName: ownerDisplayName.trim() }
      : null;

  const interval =
    typeof reviewIntervalDays === "number" && reviewIntervalDays >= 1
      ? Math.min(3650, Math.trunc(reviewIntervalDays))
      : null;

  const updated = assignPageOwner(record, owner, interval, nowIso);
  await savePageRecord(updated);

  return { ok: true, record: updated };
});

resolver.define("getSpaceDashboard", async ({ payload }) => {
  const { spaceKey, status, ownerAccountId, search } = (payload ?? {}) as {
    spaceKey?: string;
    status?: FreshnessStatus | "ALL";
    ownerAccountId?: string;
    search?: string;
  };
  const nowIso = new Date().toISOString();
  const [allRecords, globalConfig, actor] = await Promise.all([
    getAllPageRecords(),
    getGlobalConfig(),
    getCurrentUser(),
  ]);

  const spaceConfig = spaceKey ? await getSpaceConfig(spaceKey) : null;
  const dueSoonWindowDays =
    spaceConfig?.dueSoonWindowDays ?? globalConfig.dueSoonWindowDays;

  const spaceRecords = spaceKey
    ? allRecords.filter((r) => r.spaceKey === spaceKey)
    : allRecords;

  const health = computeSpaceHealth(spaceRecords, nowIso, dueSoonWindowDays);
  const items = filterFreshnessRecords(
    spaceRecords,
    { status, ownerAccountId, search },
    nowIso,
    dueSoonWindowDays
  );

  const ownerMap = new Map<string, string>();
  for (const r of spaceRecords) {
    if (r.owner) ownerMap.set(r.owner.accountId, r.owner.displayName);
  }
  const owners = Array.from(ownerMap.entries()).map(([accountId, displayName]) => ({
    accountId,
    displayName,
  }));

  return {
    ok: true,
    health,
    items,
    owners,
    actor,
    spaceConfig,
    dueSoonWindowDays,
  };
});

resolver.define("bulkMarkReviewed", async ({ payload }) => {
  const { pageIds, note } = (payload ?? {}) as { pageIds?: string[]; note?: string };
  if (!Array.isArray(pageIds) || pageIds.length === 0) {
    return { ok: false, error: "Select at least one page." };
  }

  const [globalConfig, actor] = await Promise.all([
    getGlobalConfig(),
    getCurrentUser(),
  ]);
  const nowIso = new Date().toISOString();
  const updated: Awaited<ReturnType<typeof ensurePageRecord>>[] = [];

  for (const id of pageIds) {
    const rec = await getPageRecord(id);
    if (!rec) continue;
    updated.push(
      markPageReviewed(rec, actor, nowIso, {
        note,
        fallbackIntervalDays: globalConfig.defaultReviewIntervalDays,
      })
    );
  }

  await saveManyPageRecords(updated);
  return { ok: true, updatedCount: updated.length };
});

resolver.define("exportSpaceCsv", async ({ payload }) => {
  const { spaceKey } = (payload ?? {}) as { spaceKey?: string };
  const [allRecords, globalConfig] = await Promise.all([
    getAllPageRecords(),
    getGlobalConfig(),
  ]);
  const spaceConfig = spaceKey ? await getSpaceConfig(spaceKey) : null;
  const dueSoonWindowDays =
    spaceConfig?.dueSoonWindowDays ?? globalConfig.dueSoonWindowDays;
  const target = spaceKey
    ? allRecords.filter((r) => r.spaceKey === spaceKey)
    : allRecords;

  const csv = exportFreshnessAuditCsv(target, new Date().toISOString(), dueSoonWindowDays);
  return { ok: true, csv, rowCount: target.length };
});

resolver.define("getGlobalOverview", async () => {
  const nowIso = new Date().toISOString();
  const [config, allRecords, spaces, reminderLog] = await Promise.all([
    getGlobalConfig(),
    getAllPageRecords(),
    listSpaces(),
    getReminderLog(),
  ]);

  const overallHealth = computeSpaceHealth(
    allRecords,
    nowIso,
    config.dueSoonWindowDays
  );
  const preview = buildDailyReminderDigests(allRecords, nowIso, config);

  return {
    ok: true,
    config,
    overallHealth,
    spacesCount: spaces.length,
    pendingDigestCount: preview.digests.length,
    recentReminders: reminderLog.slice(0, 15),
  };
});

resolver.define("saveGlobalConfig", async ({ payload }) => {
  const input = (payload ?? {}) as Partial<GlobalFreshnessConfig>;
  const current = await getGlobalConfig();
  const next: GlobalFreshnessConfig = {
    defaultReviewIntervalDays: clampInt(
      input.defaultReviewIntervalDays ?? current.defaultReviewIntervalDays,
      1,
      3650
    ),
    dueSoonWindowDays: clampInt(
      input.dueSoonWindowDays ?? current.dueSoonWindowDays,
      0,
      90
    ),
    reminderCooldownDays: clampInt(
      input.reminderCooldownDays ?? current.reminderCooldownDays,
      1,
      90
    ),
    dailyRemindersEnabled:
      typeof input.dailyRemindersEnabled === "boolean"
        ? input.dailyRemindersEnabled
        : current.dailyRemindersEnabled,
    postCommentReminders:
      typeof input.postCommentReminders === "boolean"
        ? input.postCommentReminders
        : current.postCommentReminders,
    updatedAt: new Date().toISOString(),
  };
  await saveGlobalConfig(next);
  return { ok: true, config: next };
});

resolver.define("saveSpaceConfig", async ({ payload }) => {
  const input = (payload ?? {}) as Partial<SpaceFreshnessConfig>;
  if (!input.spaceKey) return { ok: false, error: "Missing spaceKey." };

  const config: SpaceFreshnessConfig = {
    spaceKey: input.spaceKey,
    spaceId: input.spaceId ?? "",
    spaceName: input.spaceName ?? input.spaceKey,
    defaultReviewIntervalDays: clampInt(input.defaultReviewIntervalDays ?? 90, 1, 3650),
    dueSoonWindowDays: clampInt(input.dueSoonWindowDays ?? 14, 0, 90),
    autoTrackNewPages: Boolean(input.autoTrackNewPages),
    postCommentReminders: Boolean(input.postCommentReminders),
  };
  await saveSpaceConfig(config);
  return { ok: true, config };
});

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.trunc(value)));
}

export const handler = resolver.getDefinitions();
