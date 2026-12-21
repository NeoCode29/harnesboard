# AGENTS.md — HarnesBoard v2 Workspace (NeoKanban Harness)

> Panduan ringkas agen AI (AAIF standard, < 100 baris) untuk pengembangan **HarnesBoard v2** (`web/` + `harness/`) yang terhubung ke board NeoKanban **"HarnesBoard v2"** (`cmxlxfv2b009fvap9nkr8gu9s`).

## 1. Quick Navigation & Living Context
- **Index Konteks (18 Dokumen):** [`docs/context/INDEX.md`](docs/context/INDEX.md) *(10 Core Docs + 8 `feature-*.md`)*
- **Active Session Handoff:** [`docs/HANDOFF.md`](docs/HANDOFF.md) *(Wajib dibaca di awal setiap sesi)*
- **Spesifikasi Inti:** `PRD.md`, `ARCHITECTURE.md`, `DATABASE.md`, `API.md`, `SECURITY.md`, `BEHAVIOR.md`, `CONVENTIONS.md`
- **Design System & UI Preview:** [`docs/context/DESIGN_SYSTEM.md`](docs/context/DESIGN_SYSTEM.md) | [`docs/context/token-design.json`](docs/context/token-design.json) | [`docs/ui/`](docs/ui/)
- **Agent Config & Specialists:** [`.agents/AGENTS.md`](.agents/AGENTS.md) | [`.agents/specialists/`](.agents/specialists/)

## 2. Target Struktur Proyek (`project/v2/`)
- `web/` — Aplikasi Next.js 16 (App Router, Turbopack, React 19, TypeScript `strict`, Tailwind CSS v4, `@dnd-kit`), Prisma ORM 6 + PostgreSQL 16 (11 model inti), & Remote MCP Server (`/api/mcp`, 13 Core Tools).
- `harness/` — Agentic Harness v2 Lokal (`init`, `sync`, `status`, `gate`, template `AGENTS.md`, 4 Local AI Skills).
- `docs/context/` — 1 folder datar Living Context (Core + `feature-*.md` + `token-design.json`).
- `docs/ui/` — Preview HTML + CSS statis (`tokens.css`, `template-*.html`, `page-*.html`) untuk UI Studio.

## 3. Essential Harness Commands
```powershell
# Healthcheck & Living Context Sync (NeoKanban)
npx tsx scripts/kanban.ts ping
npx tsx scripts/kanban.ts context:check
npx tsx scripts/kanban.ts context:push
npx tsx scripts/kanban.ts tokens:push

# Kanban Task Execution Lifecycle
npx tsx scripts/kanban.ts publish <path-to-plan.md>
npx tsx scripts/kanban.ts start <cardId>
npx tsx scripts/kanban.ts check <cardId> "Step Description"
npx tsx scripts/kanban.ts review <cardId> --report "Bukti verifikasi & hasil test"

# UI Studio Sync & Handoff
npx tsx scripts/kanban.ts ui:sync
npx tsx scripts/kanban.ts ui:annotations
npx tsx scripts/kanban.ts handoff "<nama-sesi>" --summary "Ringkasan milestone..."
```

## 4. Three-Stage Agent Crew (Planner → Worker → Checker)
1. **Planner:** Baca `docs/HANDOFF.md`, `docs/context/INDEX.md`, dan `feature-*.md` terkait; pecah task ke kartu NeoKanban.
2. **Worker:** Implementasikan di `web/` atau `harness/` sesuai `CONVENTIONS.md` (TypeScript `strict`, Zod, tanpa `any`, Prisma singleton, `src/lib/` shared service untuk REST & MCP) dengan siklus TDD.
3. **Checker:** Jalankan `typecheck`, `lint`, `test`, dan audit `SECURITY.md` (PAT SHA-256 `401`/`403`/`200`, `iframe sandbox=""`) sebelum `review`.

## 5. Hard Guardrails ("Never Do")
- **CONTEXT-FIRST:** Wajib baca spesifikasi di `docs/context/` sebelum merencanakan atau menulis kode.
- **UI-FIRST PREVIEW:** Perubahan UI wajib konsisten dengan `DESIGN_SYSTEM.md` (monokrom + aksen oranye `#F97316`, hairline `1px`, `Geist`/`Geist Mono`) dan preview di `docs/ui/` / UI Studio.
- **NEVER AUTO-DONE:** Agen dilarang memindahkan kartu ke `Done`. Berhenti di `Review` dengan laporan bukti nyata (`file:line` & hasil test).
- **NO SCOPE CREEP:** Patuhi batasan v2 (`PRD.md` §6): 11 model DB saja, tanpa tabel Skill di DB Web, tanpa Vercel AI SDK.
- **NO LOG CLUTTER:** Catat progres sesi hanya di `docs/HANDOFF.md`.
