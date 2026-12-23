import api, { route } from "@forge/api";
import type { Actor, ConfluenceSpaceSummary } from "../core/types";

export interface PageMetadata {
  pageId: string;
  title: string;
  spaceKey: string;
  spaceId: string;
  version: number;
  lastUpdatedAt: string;
}

export async function getCurrentUser(): Promise<Actor> {
  try {
    const res = await api.asUser().requestConfluence(route`/wiki/rest/api/user/current`, {
      headers: { Accept: "application/json" },
    });
    if (res.ok) {
      const data = (await res.json()) as {
        accountId?: string;
        displayName?: string;
        publicName?: string;
      };
      return {
        accountId: data.accountId ?? "unknown",
        displayName: data.displayName ?? data.publicName ?? "Confluence User",
      };
    }
  } catch {
    // Fallback to anonymous actor when context unavailable
  }
  return { accountId: "unknown", displayName: "Confluence User" };
}

export async function getPageMetadata(pageId: string): Promise<PageMetadata | null> {
  try {
    const res = await api
      .asApp()
      .requestConfluence(route`/wiki/api/v2/pages/${pageId}`, {
        headers: { Accept: "application/json" },
      });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      id?: string;
      title?: string;
      spaceId?: string;
      version?: { number?: number; createdAt?: string };
    };
    const spaceId = String(data.spaceId ?? "");
    let spaceKey = spaceId;
    if (spaceId) {
      const space = await getSpaceById(spaceId);
      if (space) spaceKey = space.key;
    }
    return {
      pageId: String(data.id ?? pageId),
      title: data.title ?? `Page ${pageId}`,
      spaceKey,
      spaceId,
      version: data.version?.number ?? 1,
      lastUpdatedAt: data.version?.createdAt ?? new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function getSpaceById(spaceId: string): Promise<ConfluenceSpaceSummary | null> {
  try {
    const res = await api
      .asApp()
      .requestConfluence(route`/wiki/api/v2/spaces/${spaceId}`, {
        headers: { Accept: "application/json" },
      });
    if (!res.ok) return null;
    const data = (await res.json()) as { id?: string; key?: string; name?: string };
    return {
      id: String(data.id ?? spaceId),
      key: data.key ?? spaceId,
      name: data.name ?? data.key ?? spaceId,
    };
  } catch {
    return null;
  }
}

export async function listSpaces(): Promise<ConfluenceSpaceSummary[]> {
  try {
    const res = await api
      .asApp()
      .requestConfluence(route`/wiki/api/v2/spaces?limit=50`, {
        headers: { Accept: "application/json" },
      });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      results?: Array<{ id?: string; key?: string; name?: string }>;
    };
    return (data.results ?? []).map((s) => ({
      id: String(s.id ?? ""),
      key: s.key ?? "",
      name: s.name ?? s.key ?? "",
    }));
  } catch {
    return [];
  }
}

export async function postFooterReminderComment(
  pageId: string,
  messageText: string
): Promise<boolean> {
  try {
    const body = {
      pageId,
      body: {
        representation: "storage",
        value: `<p><strong>ClearFresh Review Reminder</strong> — ${escapeHtml(messageText)}</p>`,
      },
    };
    const res = await api
      .asApp()
      .requestConfluence(route`/wiki/api/v2/footer-comments`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
    return res.ok;
  } catch {
    return false;
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
