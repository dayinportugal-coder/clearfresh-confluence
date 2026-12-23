import React, { useCallback, useEffect, useState } from "react";
import ForgeReconciler, {
  Button,
  ButtonGroup,
  DynamicTable,
  Heading,
  Inline,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Text,
  Textfield,
  useProductContext,
} from "@forge/react";
import { invoke } from "@forge/bridge";
import type {
  EvaluatedPageRecord,
  FreshnessStatus,
  SpaceHealthSummary,
} from "../core/types";
import {
  formatDateShort,
  formatDaysRemaining,
  FreshnessLozenge,
} from "./shared";

interface SpaceDashboardPayload {
  ok: boolean;
  health: SpaceHealthSummary;
  items: EvaluatedPageRecord[];
  owners: Array<{ accountId: string; displayName: string }>;
}

const STATUS_OPTIONS = [
  { label: "All statuses", value: "ALL" },
  { label: "Stale", value: "STALE" },
  { label: "Due Soon", value: "DUE_SOON" },
  { label: "Unassigned", value: "UNASSIGNED" },
  { label: "Fresh", value: "FRESH" },
];

function SpaceDashboardApp() {
  const context = useProductContext();
  const spaceKey =
    (context?.extension as { space?: { key?: string } } | undefined)?.space?.key ?? "";

  const [data, setData] = useState<SpaceDashboardPayload | null>(null);
  const [statusFilter, setStatusFilter] = useState<FreshnessStatus | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [csvPreview, setCsvPreview] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await invoke<SpaceDashboardPayload>("getSpaceDashboard", {
      spaceKey,
      status: statusFilter,
      search,
    });
    if (res.ok) setData(res);
  }, [spaceKey, statusFilter, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleMarkReviewed = async (pageId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await invoke<{ ok: boolean }>("markAsReviewed", { pageId });
      if (res.ok) {
        setFeedback("Page marked as reviewed.");
        await load();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleBulkReviewStale = async () => {
    if (!data) return;
    const staleIds = data.items
      .filter((i) => i.status === "STALE" || i.status === "DUE_SOON")
      .map((i) => i.record.pageId);
    if (staleIds.length === 0) {
      setFeedback("No stale or due-soon pages in current view.");
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await invoke<{ ok: boolean; updatedCount?: number }>("bulkMarkReviewed", {
        pageIds: staleIds,
      });
      if (res.ok) {
        setFeedback(`Marked ${res.updatedCount ?? staleIds.length} page(s) as reviewed.`);
        await load();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = async () => {
    setBusy(true);
    try {
      const res = await invoke<{ ok: boolean; csv?: string; rowCount?: number }>(
        "exportSpaceCsv",
        { spaceKey }
      );
      if (res.ok && res.csv) {
        setCsvPreview(res.csv);
        setFeedback(`Generated CSV audit report (${res.rowCount ?? 0} rows).`);
      }
    } finally {
      setBusy(false);
    }
  };

  if (!data) {
    return <Spinner size="medium" />;
  }

  const { health, items } = data;

  const head = {
    cells: [
      { key: "title", content: "Page" },
      { key: "status", content: "Status" },
      { key: "owner", content: "Owner" },
      { key: "interval", content: "Interval" },
      { key: "nextReview", content: "Next Review" },
      { key: "action", content: "Action" },
    ],
  };

  const rows = items.map(({ record, status, daysRemaining }) => ({
    key: record.pageId,
    cells: [
      { key: "title", content: record.title },
      { key: "status", content: <FreshnessLozenge status={status} /> },
      { key: "owner", content: record.owner?.displayName ?? "Unassigned" },
      {
        key: "interval",
        content: record.reviewIntervalDays ? `${record.reviewIntervalDays}d` : "—",
      },
      {
        key: "nextReview",
        content: `${formatDateShort(record.nextReviewAt)} (${formatDaysRemaining(daysRemaining)})`,
      },
      {
        key: "action",
        content: (
          <Button
            appearance="subtle"
            isDisabled={busy}
            onClick={() => handleMarkReviewed(record.pageId)}
          >
            Mark Reviewed
          </Button>
        ),
      },
    ],
  }));

  return (
    <Stack space="space.250">
      <Heading as="h2">ClearFresh — Space Freshness Audit</Heading>

      <Text>
        Health Score: {health.healthScorePct}% | Total: {health.total} | Fresh: {health.fresh} |
        Due Soon: {health.dueSoon} | Stale: {health.stale} | Unassigned: {health.unassigned}
      </Text>

      <Inline space="space.150" alignBlock="center">
        <Select
          options={STATUS_OPTIONS}
          value={STATUS_OPTIONS.find((o) => o.value === statusFilter) ?? STATUS_OPTIONS[0]}
          onChange={(opt) => {
            if (opt && "value" in opt) {
              setStatusFilter(opt.value as FreshnessStatus | "ALL");
            }
          }}
        />
        <Textfield
          placeholder="Search page or owner..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <ButtonGroup>
          <Button appearance="primary" isDisabled={busy} onClick={handleBulkReviewStale}>
            Mark Visible Due/Stale Reviewed
          </Button>
          <Button appearance="default" isDisabled={busy} onClick={handleExportCsv}>
            Export CSV
          </Button>
        </ButtonGroup>
      </Inline>

      {feedback && (
        <SectionMessage appearance="information">
          <Text>{feedback}</Text>
        </SectionMessage>
      )}

      <DynamicTable
        head={head}
        rows={rows}
        emptyView={<Text>No tracked pages match the current filter.</Text>}
      />

      {csvPreview && (
        <SectionMessage title="CSV Audit Export" appearance="information">
          <Text>{csvPreview}</Text>
        </SectionMessage>
      )}
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <SpaceDashboardApp />
  </React.StrictMode>
);
