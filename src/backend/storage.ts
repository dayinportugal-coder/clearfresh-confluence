import { kvs } from "@forge/kvs";
import type {
  GlobalFreshnessConfig,
  PageFreshnessRecord,
  ReminderLogEntry,
  SpaceFreshnessConfig,
} from "../core/types";
import { createDefaultGlobalConfig } from "../core/freshnessEngine";

const KEY_GLOBAL_CONFIG = "clearfresh:global-config";
const KEY_SPACE_CONFIGS = "clearfresh:space-configs";
const KEY_TRACKED_PAGE_IDS = "clearfresh:tracked-page-ids";
const KEY_REMINDER_LOG = "clearfresh:reminder-log";
const pageKey = (pageId: string) => `clearfresh:page:${pageId}`;

const MAX_REMINDER_LOG = 500;

export async function getGlobalConfig(): Promise<GlobalFreshnessConfig> {
  const stored = await kvs.get<GlobalFreshnessConfig>(KEY_GLOBAL_CONFIG);
  if (stored && typeof stored.defaultReviewIntervalDays === "number") {
    return stored;
  }
  const initial = createDefaultGlobalConfig(new Date().toISOString());
  await kvs.set(KEY_GLOBAL_CONFIG, initial);
  return initial;
}

export async function saveGlobalConfig(config: GlobalFreshnessConfig): Promise<void> {
  await kvs.set(KEY_GLOBAL_CONFIG, config);
}

export async function getSpaceConfigs(): Promise<Record<string, SpaceFreshnessConfig>> {
  const stored = await kvs.get<Record<string, SpaceFreshnessConfig>>(KEY_SPACE_CONFIGS);
  return stored ?? {};
}

export async function getSpaceConfig(spaceKey: string): Promise<SpaceFreshnessConfig | null> {
  const all = await getSpaceConfigs();
  return all[spaceKey] ?? null;
}

export async function saveSpaceConfig(config: SpaceFreshnessConfig): Promise<void> {
  const all = await getSpaceConfigs();
  all[config.spaceKey] = config;
  await kvs.set(KEY_SPACE_CONFIGS, all);
}

export async function getTrackedPageIds(): Promise<string[]> {
  const ids = await kvs.get<string[]>(KEY_TRACKED_PAGE_IDS);
  return Array.isArray(ids) ? ids : [];
}

export async function getPageRecord(pageId: string): Promise<PageFreshnessRecord | null> {
  const rec = await kvs.get<PageFreshnessRecord>(pageKey(pageId));
  return rec ?? null;
}

export async function savePageRecord(record: PageFreshnessRecord): Promise<void> {
  await kvs.set(pageKey(record.pageId), record);
  const ids = await getTrackedPageIds();
  if (!ids.includes(record.pageId)) {
    await kvs.set(KEY_TRACKED_PAGE_IDS, [...ids, record.pageId]);
  }
}

export async function saveManyPageRecords(records: PageFreshnessRecord[]): Promise<void> {
  if (records.length === 0) return;
  const ids = new Set(await getTrackedPageIds());
  let idsChanged = false;
  for (const record of records) {
    await kvs.set(pageKey(record.pageId), record);
    if (!ids.has(record.pageId)) {
      ids.add(record.pageId);
      idsChanged = true;
    }
  }
  if (idsChanged) {
    await kvs.set(KEY_TRACKED_PAGE_IDS, Array.from(ids));
  }
}

export async function getAllPageRecords(): Promise<PageFreshnessRecord[]> {
  const ids = await getTrackedPageIds();
  if (ids.length === 0) return [];
  const results = await Promise.all(ids.map((id) => getPageRecord(id)));
  return results.filter((r): r is PageFreshnessRecord => r !== null);
}

export async function getReminderLog(): Promise<ReminderLogEntry[]> {
  const entries = await kvs.get<ReminderLogEntry[]>(KEY_REMINDER_LOG);
  return Array.isArray(entries) ? entries : [];
}

export async function appendReminderLog(entries: ReminderLogEntry[]): Promise<void> {
  if (entries.length === 0) return;
  const current = await getReminderLog();
  const next = [...entries, ...current].slice(0, MAX_REMINDER_LOG);
  await kvs.set(KEY_REMINDER_LOG, next);
}
