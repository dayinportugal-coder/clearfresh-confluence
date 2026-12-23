import React, { useCallback, useEffect, useState } from "react";
import ForgeReconciler, {
  Button,
  Heading,
  Inline,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  useProductContext,
} from "@forge/react";
import { invoke } from "@forge/bridge";
import type { Actor, FreshnessStatus, PageFreshnessRecord } from "../core/types";
import {
  formatDateShort,
  formatDaysRemaining,
  FreshnessLozenge,
} from "./shared";

interface PageFreshnessPayload {
  ok: boolean;
  record: PageFreshnessRecord;
  status: FreshnessStatus;
  daysRemaining: number | null;
  actor: Actor;
  defaultIntervalDays: number;
  dueSoonWindowDays: number;
}

function PageBylineApp() {
  const context = useProductContext();
  const pageId =
    (context?.extension as { content?: { id?: string } } | undefined)?.content?.id ?? "";

  const [data, setData] = useState<PageFreshnessPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!pageId) return;
    const res = await invoke<PageFreshnessPayload>("getPageFreshness", { pageId });
    if (res.ok) setData(res);
  }, [pageId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleMarkReviewed = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await invoke<{ ok: boolean; error?: string }>("markAsReviewed", {
        pageId,
      });
      if (!res.ok) {
        setFeedback(res.error ?? "Could not mark page as reviewed.");
      } else {
        setFeedback("Marked as reviewed. Next review date updated.");
        await load();
      }
    } finally {
      setBusy(false);
    }
  };

  if (!pageId || !data) {
    return <Spinner size="medium" />;
  }

  const { record, status, daysRemaining } = data;

  return (
    <Stack space="space.150">
      <Inline space="space.150" alignBlock="center">
        <Heading as="h4">ClearFresh</Heading>
        <FreshnessLozenge status={status} />
      </Inline>

      <Text>
        Owner: {record.owner ? record.owner.displayName : "Unassigned"} | Interval:{" "}
        {record.reviewIntervalDays ? `${record.reviewIntervalDays} days` : "Not set"}
      </Text>

      <Text>
        Last reviewed: {formatDateShort(record.lastReviewedAt)} | Next review:{" "}
        {formatDateShort(record.nextReviewAt)} ({formatDaysRemaining(daysRemaining)})
      </Text>

      {feedback && (
        <SectionMessage appearance="information">
          <Text>{feedback}</Text>
        </SectionMessage>
      )}

      <Inline space="space.100">
        <Button appearance="primary" isDisabled={busy} onClick={handleMarkReviewed}>
          Mark as Reviewed
        </Button>
      </Inline>
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <PageBylineApp />
  </React.StrictMode>
);
