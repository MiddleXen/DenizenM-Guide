# DenizenM Guide

High-performance Markdown guide & server documentation web app for **[denizenm-guide.middlexen.dev](https://denizenm-guide.middlexen.dev)**.

- **Layout & Navigation**: Mirrors the ergonomics and button placement of [guide.denizenscript.com](https://guide.denizenscript.com/) (persistent left sidebar with Home link, instant search, collapsible section tree; top breadcrumbs + `View source` / `Edit` buttons; inline & right-hand Table of Contents; bottom `Previous` / `Next` navigation).
- **Design System**: Shares the exact visual design of **[DenizenM-Meta](https://github.com/MiddleXen/DenizenM-Meta)** (Next.js 16, React 19, Tailwind CSS v4, 4 themes — Pitch Black, Emerald, Graphite, Light — Space Grotesk + Plus Jakarta Sans + JetBrains Mono, and authentic DenizenScript syntax highlighting with color-coded `dscript_green` / `dscript_blue` / `dscript_yellow` / `dscript_red` sample blocks).
- **Separated Content Repository**: All Markdown guides and images live cleanly in **[MiddleXen/DenizenM-Guide-Content](https://github.com/MiddleXen/DenizenM-Guide-Content)** and sync automatically without rebuilding Next.js!

---

## Architecture

| Repository | Purpose |
|---|---|
| `MiddleXen/DenizenM-Guide` (this repo) | Next.js 16 application, Markdown/Sphinx parser, DenizenScript syntax highlighter, search API, live reload endpoints |
| `MiddleXen/DenizenM-Guide-Content` | Pure `.md` guides, screenshots/GIFs, and `guide.yaml` site settings |

### Live Content Updates (Zero Rebuild!)

Whenever you edit, translate, or add `.md` guides in `MiddleXen/DenizenM-Guide-Content`:
1. The VDS systemd timer (`denizenm-guide-sync.timer`) polls GitHub via git smart-HTTP (`GET /api/check-update`) every 3 minutes — zero GitHub API rate limit.
2. You can also configure a GitHub push webhook to `POST https://denizenm-guide.middlexen.dev/webhook/reload` (signed with `RELOAD_WEBHOOK_TOKEN`) for instant reloads.
3. On update, the server atomically swaps the synced Markdown & images and refreshes the in-memory guide index + Next.js cache in place.

---

## Local Development

```bash
npm install
npm run sync-guides   # pulls MiddleXen/DenizenM-Guide-Content into cache/content & public/guide-assets
npm run dev           # starts at http://localhost:8099
```

To preview local edits from a cloned `DenizenM-Guide-Content` folder without pushing to GitHub:

```bash
GUIDE_CONTENT_DIR=/path/to/DenizenM-Guide-Content npm run dev
```

## Tests & Production Build

```bash
npm test
npm run build
npm start
```
