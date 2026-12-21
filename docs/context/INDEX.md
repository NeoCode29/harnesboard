# INDEX — Living Context Hub HarnesBoard v2

> **Folder Datar:** `project/v2/docs/context/`  
> **Status:** Lengkap (10 Core Docs + 8 Feature Docs)

Dokumen ini adalah titik masuk (*entrypoint*) bagi manusia dan AI Agent untuk menavigasi seluruh spesifikasi HarnesBoard v2 secara terstruktur (*progressive disclosure*).

---

## 1. Dokumen Inti (`scope: CORE`)

| # | File | Peran Utama |
| :-: | :--- | :--- |
| 1 | `INDEX.md` | Peta navigasi seluruh dokumen konteks & preview UI Studio (file ini). |
| 2 | `PRD.md` | Visi produk, 4 pilar utama, aktor, 4 rute web, 13 MCP tools, dan batasan v2. |
| 3 | `ARCHITECTURE.md` | Arsitektur 3-Layer Decoupled, stack Next.js 16 + Prisma 6 + Remote MCP + Harness v2. |
| 4 | `DATABASE.md` | Skema PostgreSQL 16 (11 model inti `prisma/schema.prisma`) & aturan integritas data. |
| 5 | `API.md` | Kontrak REST API (`/api/*`) dan 13 Core Tools Remote MCP (`/api/mcp`). |
| 6 | `SECURITY.md` | Model PAT *Zero Trust* (SHA-256), RBAC (`401`/`403`/`200`), *Separation of Duties*, dan isolasi `iframe`. |
| 7 | `BEHAVIOR.md` | 4 Aturan Emas AI Agent, siklus 3-Stage, format *Context Report*, dan 4 Local AI Skills. |
| 8 | `DESIGN_SYSTEM.md` | Panduan visual monokrom (hitam/abu) + aksen oranye, grid, hairline, dan ikon datar. |
| 9 | `token-design.json` | Token warna, tipografi sans-serif, spacing (*breathing room*), radius, dan ikon. |
| 10 | `CONVENTIONS.md` | Struktur folder, standar TypeScript strict + Zod, penamaan, error handling, dan Git. |

---

## 2. Dokumen Per Fitur (`scope: FEATURE`)

| # | File | Cakupan Modul |
| :-: | :--- | :--- |
| 1 | `feature-auth-pat.md` | `/login`, `/register`, `hb_session` JWT, dan manajemen PAT di `/settings`. |
| 2 | `feature-board-members.md` | Dashboard `/`, inisialisasi board (5 kolom tetap, konteks kosong), dan RBAC anggota. |
| 3 | `feature-kanban-review-gate.md` | Tab 1 Kanban, *Context Report*, checklist verifikasi reviewer, dan *Review Gate*. |
| 4 | `feature-living-context.md` | Tab 2 Living Context Hub (flat docs, auto-versioning, deteksi `OUTDATED`). |
| 5 | `feature-ui-studio.md` | Tab 3 UI Studio Sandbox (`PAGE`/`TEMPLATE`, `iframe sandbox=""`, Pin Revisi → `To Do`). |
| 6 | `feature-trace-log.md` | Tab 4 Trace Log (4 kartu metrik A/B Testing + tabel kronologis *append-only*). |
| 7 | `feature-remote-mcp.md` | Remote MCP Server (`/api/mcp`, Streamable HTTP, 13 Core Tools). |
| 8 | `feature-harness-cli.md` | Harness v2 lokal (`init`, `sync`, `status`, `gate`, `AGENTS.md`, 4 Local AI Skills). |

---

## 3. Preview UI Studio (`project/v2/docs/ui/`)

- `tokens.css` — Stylesheet token (`Geist` + `Geist Mono`) & komponen dasar.
- **9 Template Komponen Modular (`TEMPLATE`):**
  - `template-foundation-palette.html` — Palet Monokrom & Aksen Oranye (`Layout`).
  - `template-controls-inputs.html` — Tombol, Status Badge & Form Input (`Input`).
  - `template-kanban-review-card.html` — Kartu Kanban & Review Gate Checklist (`Card`).
  - `template-kpi-metrics.html` — Kartu Metrik KPI Trace Log (`Data Display`).
  - `template-iconography.html` — Flat Monochrome Icons 1.5px (`Layout`).
  - `template-modals-dialogs.html` — 4 Modal Inti: Board, Card, Members, Konfirmasi PAT (`Feedback`).
  - `template-alerts-toasts.html` — Varian Alert Review Gate (`422`), Toast & Action Menu (`Feedback`).
  - `template-discussion-empty-states.html` — Diskusi AI/Human & Empty State (`Data Display`).
  - `template-card-task-dialog.html` — Dialog Detail Kartu Tugas 2-Kolom (Deskripsi, Linked UI Pins, Checklist Review Gate, Diskusi AI/Human, & Sidebar Metadata) (`Feedback`).
- **8 Halaman Prototipe (`PAGE`):**
  - `page-login.html` — Preview `/login` (`Auth`).
  - `page-register.html` — Preview `/register` (`Auth`).
  - `page-dashboard.html` — Preview `/` (`Dashboard`).
  - `page-board-workspace.html` — Preview `/boards/[id]` Tab 1 Kanban + Review Gate (`Workspace`).
  - `page-living-context.html` — Preview `/boards/[id]#context` Tab 2 Living Context Hub (`Workspace`).
  - `page-ui-studio.html` — Preview `/boards/[id]#ui-studio` Tab 3 UI Studio + Pin Revisi (`Workspace`).
  - `page-trace-log.html` — Preview `/boards/[id]#trace-log` Tab 4 Trace Log (`Workspace`).
  - `page-settings.html` — Preview `/settings` Manajemen PAT (`Settings`).
