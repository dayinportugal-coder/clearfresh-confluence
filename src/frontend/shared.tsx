import { Lozenge } from "@forge/react";
import type { FreshnessStatus } from "../core/types";

export function FreshnessLozenge({ status }: { status: FreshnessStatus }) {
  switch (status) {
    case "FRESH":
      return <Lozenge appearance="success">Fresh</Lozenge>;
    case "DUE_SOON":
      return <Lozenge appearance="moved">Due Soon</Lozenge>;
    case "STALE":
      return <Lozenge appearance="removed">Stale</Lozenge>;
    default:
      return <Lozenge appearance="default">Unassigned</Lozenge>;
  }
}

export function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return "—";
  return iso.slice(0, 10);
}

export function formatDaysRemaining(daysRemaining: number | null): string {
  if (daysRemaining === null) return "No schedule";
  if (daysRemaining < 0) {
    const overdue = Math.abs(daysRemaining);
    return `${overdue}d overdue`;
  }
  if (daysRemaining === 0) return "Due today";
  return `In ${daysRemaining}d`;
}
