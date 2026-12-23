import type { PageFreshnessRecord } from "./types";
import { classifyFreshnessStatus } from "./freshnessEngine";

const FORMULA_TRIGGER_CHARS = new Set(["=", "+", "-", "@", "\t", "\r"]);

/**
 * RFC 4180 CSV cell escaping with spreadsheet formula-injection protection.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let str = String(value);
  if (str.length > 0 && FORMULA_TRIGGER_CHARS.has(str[0])) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const CSV_HEADERS = [
  "Page ID",
  "Title",
  "Space",
  "Status",
  "Owner",
  "Owner Account ID",
  "Review Interval (Days)",
  "Last Reviewed",
  "Next Review Due",
  "Days Remaining",
  "Last Updated",
  "Review Count",
];

export function exportFreshnessAuditCsv(
  records: PageFreshnessRecord[],
  nowIso: string,
  dueSoonWindowDays = 14
): string {
  const lines: string[] = [CSV_HEADERS.map(escapeCsvCell).join(",")];

  for (const record of records) {
    const { status, daysRemaining } = classifyFreshnessStatus(
      record,
      nowIso,
      dueSoonWindowDays
    );
    const row = [
      record.pageId,
      record.title,
      record.spaceKey,
      status,
      record.owner?.displayName ?? "Unassigned",
      record.owner?.accountId ?? "",
      record.reviewIntervalDays ?? "",
      record.lastReviewedAt ? record.lastReviewedAt.slice(0, 10) : "",
      record.nextReviewAt ? record.nextReviewAt.slice(0, 10) : "",
      daysRemaining === null ? "" : daysRemaining,
      record.lastUpdatedAt ? record.lastUpdatedAt.slice(0, 10) : "",
      record.reviewHistory.length,
    ];
    lines.push(row.map(escapeCsvCell).join(","));
  }

  return lines.join("\r\n");
}
