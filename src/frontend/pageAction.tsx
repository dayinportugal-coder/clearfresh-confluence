import React, { useCallback, useEffect, useState } from "react";
import ForgeReconciler, {
  Button,
  ButtonGroup,
  Heading,
  Inline,
  Label,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Text,
  Textfield,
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
}

const INTERVAL_OPTIONS = [
  { label: "Every 30 days", value: "30" },
  { label: "Every 60 days", value: "60" },
  { label: "Every 90 days (Quarterly)", value: "90" },
  { label: "Every 180 days (Biannual)", value: "180" },
  { label: "Every 365 days (Annual)", value: "365" },
];

function PageActionApp() {
  const context = useProductContext();
  const pageId =
    (context?.extension as { content?: { id?: string } } | undefined)?.content?.id ?? "";

  const [data, setData] = useState<PageFreshnessPayload | null>(null);
  const [ownerName, setOwnerName] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [intervalStr, setIntervalStr] = useState("90");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!pageId) return;
    const res = await invoke<PageFreshnessPayload>("getPageFreshness", { pageId });
    if (res.ok) {
      setData(res);
      setOwnerName(res.record.owner?.displayName ?? res.actor.displayName);
      setOwnerId(res.record.owner?.accountId ?? res.actor.accountId);
      setIntervalStr(String(res.record.reviewIntervalDays ?? res.defaultIntervalDays));
    }
  }, [pageId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveOwnership = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await invoke<{ ok: boolean; error?: string }>("updatePageOwnership", {
        pageId,
        ownerAccountId: ownerId,
        ownerDisplayName: ownerName,
        reviewIntervalDays: Number(intervalStr) || 90,
      });
      setFeedback(res.ok ? "Owner and review interval saved." : res.error ?? "Save failed.");
      if (res.ok) await load();
    } finally {
      setBusy(false);
    }
  };

  const handleMarkReviewed = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await invoke<{ ok: boolean; error?: string }>("markAsReviewed", {
        pageId,
        note,
      });
      if (res.ok) {
        setNote("");
        setFeedback("Page marked as reviewed.");
        await load();
      } else {
        setFeedback(res.error ?? "Could not mark reviewed.");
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
    <Stack space="space.200">
      <Inline space="space.150" alignBlock="center">
        <Heading as="h3">ClearFresh — Review & Owner</Heading>
        <FreshnessLozenge status={status} />
      </Inline>

      <Text>
        Current schedule: {formatDateShort(record.nextReviewAt)} (
        {formatDaysRemaining(daysRemaining)}) | Total reviews: {record.reviewHistory.length}
      </Text>

      <Stack space="space.100">
        <Label labelFor="cf-owner-name">Page Owner Display Name</Label>
        <Textfield
          id="cf-owner-name"
          value={ownerName}
          onChange={(e) => setOwnerName(e.target.value)}
        />

        <Label labelFor="cf-interval">Review Interval</Label>
        <Select
          inputId="cf-interval"
          options={INTERVAL_OPTIONS}
          value={INTERVAL_OPTIONS.find((o) => o.value === intervalStr) ?? INTERVAL_OPTIONS[2]}
          onChange={(opt) => {
            if (opt && "value" in opt) setIntervalStr(String(opt.value));
          }}
        />

        <Label labelFor="cf-note">Optional Review Note</Label>
        <Textfield
          id="cf-note"
          placeholder="e.g. Verified deployment steps for Q1"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </Stack>

      {feedback && (
        <SectionMessage appearance="information">
          <Text>{feedback}</Text>
        </SectionMessage>
      )}

      <ButtonGroup>
        <Button appearance="primary" isDisabled={busy} onClick={handleMarkReviewed}>
          Mark as Reviewed
        </Button>
        <Button appearance="default" isDisabled={busy} onClick={handleSaveOwnership}>
          Save Owner & Interval
        </Button>
      </ButtonGroup>

      {record.reviewHistory.length > 0 && (
        <Stack space="space.075">
          <Heading as="h4">Recent Reviews</Heading>
          {record.reviewHistory.slice(0, 5).map((entry, idx) => (
            <Text key={`${entry.reviewedAt}-${idx}`}>
              {formatDateShort(entry.reviewedAt)} — {entry.reviewedBy.displayName} (v
              {entry.pageVersion}){entry.note ? `: ${entry.note}` : ""}
            </Text>
          ))}
        </Stack>
      )}
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <PageActionApp />
  </React.StrictMode>
);
