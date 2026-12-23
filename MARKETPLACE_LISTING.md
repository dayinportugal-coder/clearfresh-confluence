# ClearFresh — Atlassian Marketplace Listing Copy

Ready-to-paste copy and metadata for Atlassian Marketplace submission (Confluence Cloud · 100% Atlassian Forge · Runs on Atlassian).

---

## App Identity
- **App Name:** ClearFresh — Page Owners, Review Intervals & Stale Content Audit
- **Short Name:** ClearFresh
- **Vendor / Author:** Pedro Carvalho (Day in Portugal)
- **Support Email:** dayinportugal@gmail.com
- **Host Product:** Confluence Cloud
- **Architecture:** 100% Atlassian Forge (UI Kit native · `Runs on Atlassian` · zero external servers · zero egress)
- **Categories:** Documentation, Content Management, Admin Tools

---

## Tagline (120 chars max)
Assign page owners, set 30–365 day review intervals, audit stale Confluence pages per space, and mark reviewed in one click.

---

## Search Keywords
`stale pages`, `outdated content`, `page review`, `content owner`, `page owner`, `review reminder`, `content lifecycle`, `documentation audit`, `freshness`, `confluence governance`

---

## Marketplace Highlights (3 Core Value Props)

### 1. Native Page Byline & One-Click "Mark as Reviewed"
Every Confluence page displays its freshness status (`Fresh`, `Due Soon`, `Stale`, `Unassigned`), assigned Page Owner, review interval (30, 60, 90, 180, or 365 days), and next review date right in the page byline. Owners confirm accuracy with one click — no heavy workflow overhead.

### 2. Space Freshness Audit Dashboard & CSV Export
Give space admins a real-time Space Health Score (%), filterable audit table by status, owner, or keyword, bulk "Mark as Reviewed" actions, and spreadsheet-safe CSV export for internal documentation reviews.

### 3. Daily Deduplicated Reminders — 100% Runs on Atlassian
A native Forge daily scheduled trigger groups due-soon and stale pages by owner with a configurable cooldown (default 7 days) so teams never suffer reminder fatigue. Built 100% on Atlassian Forge with zero external servers and zero data egress.

---

## Full Marketplace Description

**Stop letting outdated SOPs, runbooks, and onboarding wikis erode trust in Confluence.**

Confluence spaces grow fast, and stale pages quietly pile up until someone follows an outdated deployment runbook or an old HR policy. Heavy content-lifecycle suites require complex rules, external servers, and enterprise pricing.

**ClearFresh** keeps documentation fresh with zero clutter:

- **Clear Page Ownership:** Assign a Page Owner and review cadence (`30`, `60`, `90`, `180`, or `365` days) from any page's byline or action menu.
- **Instant Freshness Statuses:** Every tracked page is classified automatically using UTC calendar arithmetic:
  - **Fresh** — reviewed and outside the warning window
  - **Due Soon** — due within the configured warning window (default 14 days)
  - **Stale** — overdue for review
  - **Unassigned** — missing an owner or review schedule
- **One-Click "Mark as Reviewed":** Reset the review clock, log the reviewer, page version, and optional note, and clear pending reminder markers in one click.
- **Space Freshness Audit Dashboard:** Track each space's Health Score %, filter stale or unassigned pages, run bulk reviews, and export a clean CSV report.
- **Smart Daily Reminders:** Deduplicated per-owner daily digests respect your reminder cooldown and escalate automatically when a page transitions from *Due Soon* to *Stale*. Optional footer reminder comments can be toggled on or off globally.
- **100% Runs on Atlassian (Zero Egress):** No external backend, no third-party database, and no page body content copied out of Confluence. All schedules live inside Atlassian Forge Storage.

*(Note: ClearFresh focuses strictly on content freshness, ownership, and review reminders — not formal multi-stage approval sign-offs or read-confirmation campaigns.)*

---

## Pricing Table (EUR)

Free forever for small teams up to 10 users. 30-day free trial on all paid tiers.

| Confluence User Tier | Monthly Price (EUR) | Annual Equivalent (10 mo / 12) |
| --- | --- | --- |
| 1–10 users | **€0 (Free)** | €0 / year |
| 11–100 users | **€1.20** / user / month | €1.00 / user / month |
| 101–250 users | **€0.90** / user / month | €0.75 / user / month |
| 251–1,000 users | **€0.55** / user / month | €0.46 / user / month |
| 1,001+ users | **€0.35** / user / month | €0.29 / user / month |

*All billing, invoicing, and tax calculation are handled directly by Atlassian Marketplace.*

---

## Permission Scopes Justification

| Scope | Justification |
| --- | --- |
| `read:page:confluence` | Read page title, version number, and last-updated timestamp for freshness tracking. |
| `read:space:confluence` | List spaces and associate tracked pages with their space key. |
| `read:confluence-user` | Identify the current reviewer and display assigned owner names. |
| `read:confluence-content.summary` | Load lightweight page metadata for Space Freshness Audit views. |
| `write:confluence-content` | Optional: post a polite footer reminder comment on overdue pages only when explicitly enabled by an admin. |
| `storage:app` | Store review schedules, history, and reminder cooldown markers inside Atlassian Forge Storage. |

---

## Public Links (GitHub Pages)
- **Homepage / Overview:** https://dayinportugal-coder.github.io/clearfresh-confluence/
- **Interactive Live Demo:** https://dayinportugal-coder.github.io/clearfresh-confluence/demo.html
- **Documentation:** https://dayinportugal-coder.github.io/clearfresh-confluence/docs.html
- **Security & Architecture:** https://dayinportugal-coder.github.io/clearfresh-confluence/security.html
- **Privacy Policy:** https://dayinportugal-coder.github.io/clearfresh-confluence/privacy.html
- **Terms of Service (EULA):** https://dayinportugal-coder.github.io/clearfresh-confluence/terms.html
- **Support:** https://dayinportugal-coder.github.io/clearfresh-confluence/support.html

---

## Visual Assets (`assets/`)
- `assets/icon.svg` — Vector app icon
- `assets/icon-512.png` — 512×512 PNG app icon
- `assets/icon-144.png` — 144×144 PNG Marketplace logo
- `assets/screenshots/01-space-freshness-dashboard.png` — 1280×800 Space Freshness Audit Dashboard
- `assets/screenshots/02-page-byline-review.png` — 1280×800 Confluence Page Byline & 1-Click Mark as Reviewed
- `assets/screenshots/03-edit-owner-interval.png` — 1280×800 Edit Owner & Review Interval Modal
- `assets/screenshots/04-daily-reminder-digest.png` — 1280×800 Daily Review Reminder Digest Preview

---

## Pre-Submission Checklist (For Pedro Before Publishing)
- [ ] Run `forge login` and `forge register` to replace the placeholder `app.id` in `manifest.yml`.
- [ ] Run `forge lint` and confirm 0 warnings/errors.
- [ ] Run `forge deploy -e production` and `forge install` on a test Confluence Cloud site to verify all 4 UI Kit modules live.
- [ ] Push `docs/` to `dayinportugal-coder/clearfresh-confluence` and enable GitHub Pages on `main / docs`.
- [ ] Verify public vendor profile, listing, EULA, and Privacy Policy in an incognito window (no residential address exposed).
