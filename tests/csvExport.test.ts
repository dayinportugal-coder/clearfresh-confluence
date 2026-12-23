import { describe, expect, it } from "vitest";
import { escapeCsvCell, exportFreshnessAuditCsv } from "../src/core/csvExport";
import type { PageFreshnessRecord } from "../src/core/types";

describe("csvExport — RFC 4180 & formula injection protection", () => {
  it("escapes commas, double quotes, and newlines", () => {
    expect(escapeCsvCell('Runbook, "Prod"')).toBe('"Runbook, ""Prod"""');
    expect(escapeCsvCell("Line 1\nLine 2")).toBe('"Line 1\nLine 2"');
    expect(escapeCsvCell(null)).toBe("");
  });

  it("neutralizes spreadsheet formula injection prefixes", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("+1+1")).toBe("'+1+1");
    expect(escapeCsvCell("-2+3")).toBe("'-2+3");
    expect(escapeCsvCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
  });

  it("exports full audit CSV with header and computed freshness statuses", () => {
    const records: PageFreshnessRecord[] = [
      {
        pageId: "42",
        title: 'Deploy Guide, "EU-West"',
        spaceKey: "ENG",
        spaceId: "sp-1",
        currentVersion: 7,
        lastUpdatedAt: "2026-10-01T00:00:00Z",
        owner: { accountId: "acc-1", displayName: "Ana Costa" },
        reviewIntervalDays: 90,
        lastReviewedAt: "2026-10-01T00:00:00Z",
        lastReviewedBy: { accountId: "acc-1", displayName: "Ana Costa" },
        nextReviewAt: "2026-12-30T00:00:00Z",
        reviewHistory: [
          {
            reviewedAt: "2026-10-01T00:00:00Z",
            reviewedBy: { accountId: "acc-1", displayName: "Ana Costa" },
            pageVersion: 7,
          },
        ],
        lastRemindedAt: null,
        lastRemindedStatus: null,
      },
    ];

    const csv = exportFreshnessAuditCsv(records, "2026-12-23T00:00:00Z", 14);
    const lines = csv.split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("Page ID,Title,Space,Status,Owner");
    expect(lines[1]).toContain('42,"Deploy Guide, ""EU-West""",ENG,DUE_SOON,Ana Costa,acc-1,90,2026-10-01,2026-12-30,7,2026-10-01,1');
  });
});
