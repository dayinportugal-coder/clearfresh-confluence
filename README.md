# ClearFresh for Confluence Cloud

Page owners, review intervals (30–365 days), Space Freshness Audit dashboard, daily deduplicated reminders, and one-click **"Mark as Reviewed"** — built 100% on Atlassian Forge (`Runs on Atlassian`, zero external servers, zero egress).

## Local Verification
```bash
npm install
npm run typecheck
npm test
```

## Structure
- `manifest.yml` — Forge app manifest (Content Byline, Page Action, Space Page, Global Settings, `avi:confluence:updated:page` trigger, daily `scheduledTrigger`).
- `src/core/` — Pure TypeScript freshness engine, reminder deduplication & digest builder, and RFC 4180 CSV exporter.
- `src/backend/` — Forge Resolver, Forge Storage (`@forge/kvs`), Confluence REST v2 client, and event/scheduled triggers.
- `src/frontend/` — Forge UI Kit (`@forge/react`, `render: native`) components.
- `tests/` — Vitest unit & integration test suite.
- `docs/` — Static GitHub Pages website + interactive standalone live demo (`docs/demo.html`).
- `assets/` — App icon (`icon.svg`, `icon-512.png`, `icon-144.png`) and 1280×800 Marketplace screenshots.
- `MARKETPLACE_LISTING.md` — Ready-to-submit Atlassian Marketplace listing copy and pricing in €.

Built by **Pedro Carvalho** (**Day in Portugal**) · `dayinportugal@gmail.com`.
