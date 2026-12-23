import React, { useCallback, useEffect, useState } from "react";
import ForgeReconciler, {
  Button,
  Checkbox,
  Heading,
  Label,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  Textfield,
} from "@forge/react";
import { invoke } from "@forge/bridge";
import type {
  GlobalFreshnessConfig,
  ReminderLogEntry,
  SpaceHealthSummary,
} from "../core/types";
import { formatDateShort } from "./shared";

interface GlobalOverviewPayload {
  ok: boolean;
  config: GlobalFreshnessConfig;
  overallHealth: SpaceHealthSummary;
  spacesCount: number;
  pendingDigestCount: number;
  recentReminders: ReminderLogEntry[];
}

function GlobalSettingsApp() {
  const [data, setData] = useState<GlobalOverviewPayload | null>(null);
  const [defaultInterval, setDefaultInterval] = useState("90");
  const [dueSoonWindow, setDueSoonWindow] = useState("14");
  const [cooldownDays, setCooldownDays] = useState("7");
  const [dailyEnabled, setDailyEnabled] = useState(true);
  const [commentEnabled, setCommentEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await invoke<GlobalOverviewPayload>("getGlobalOverview");
    if (res.ok) {
      setData(res);
      setDefaultInterval(String(res.config.defaultReviewIntervalDays));
      setDueSoonWindow(String(res.config.dueSoonWindowDays));
      setCooldownDays(String(res.config.reminderCooldownDays));
      setDailyEnabled(res.config.dailyRemindersEnabled);
      setCommentEnabled(res.config.postCommentReminders);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await invoke<{ ok: boolean }>("saveGlobalConfig", {
        defaultReviewIntervalDays: Number(defaultInterval) || 90,
        dueSoonWindowDays: Number(dueSoonWindow) || 14,
        reminderCooldownDays: Number(cooldownDays) || 7,
        dailyRemindersEnabled: dailyEnabled,
        postCommentReminders: commentEnabled,
      });
      setFeedback(res.ok ? "Global ClearFresh settings saved." : "Could not save settings.");
      if (res.ok) await load();
    } finally {
      setBusy(false);
    }
  };

  if (!data) {
    return <Spinner size="medium" />;
  }

  const { overallHealth, spacesCount, pendingDigestCount, recentReminders } = data;

  return (
    <Stack space="space.250">
      <Heading as="h2">ClearFresh — Global Settings</Heading>

      <Text>
        Site Health: {overallHealth.healthScorePct}% across {overallHealth.total} tracked page(s)
        in {spacesCount} space(s) | Pending owner digests: {pendingDigestCount}
      </Text>

      <Stack space="space.150">
        <Label labelFor="cf-default-interval">Default Review Interval (days)</Label>
        <Textfield
          id="cf-default-interval"
          value={defaultInterval}
          onChange={(e) => setDefaultInterval(e.target.value)}
        />

        <Label labelFor="cf-due-soon">Due Soon Warning Window (days before due date)</Label>
        <Textfield
          id="cf-due-soon"
          value={dueSoonWindow}
          onChange={(e) => setDueSoonWindow(e.target.value)}
        />

        <Label labelFor="cf-cooldown">Reminder Cooldown (minimum days between reminders)</Label>
        <Textfield
          id="cf-cooldown"
          value={cooldownDays}
          onChange={(e) => setCooldownDays(e.target.value)}
        />

        <Checkbox
          label="Enable daily review reminder digests"
          isChecked={dailyEnabled}
          onChange={(e) => setDailyEnabled(Boolean(e.target.checked))}
        />

        <Checkbox
          label="Also post a footer reminder comment on overdue Confluence pages"
          isChecked={commentEnabled}
          onChange={(e) => setCommentEnabled(Boolean(e.target.checked))}
        />
      </Stack>

      {feedback && (
        <SectionMessage appearance="information">
          <Text>{feedback}</Text>
        </SectionMessage>
      )}

      <Button appearance="primary" isDisabled={busy} onClick={handleSave}>
        Save Global Settings
      </Button>

      {recentReminders.length > 0 && (
        <Stack space="space.075">
          <Heading as="h4">Recent Daily Reminder Runs</Heading>
          {recentReminders.slice(0, 8).map((entry) => (
            <Text key={entry.id}>
              {formatDateShort(entry.sentAt)} — {entry.ownerDisplayName}: {entry.staleCount}{" "}
              stale, {entry.dueSoonCount} due soon ({entry.pageIds.length} page(s))
            </Text>
          ))}
        </Stack>
      )}
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <GlobalSettingsApp />
  </React.StrictMode>
);
