# Antigravity Agent Configuration — HarnesBoard v2 (NeoKanban Harness)

Konfigurasi operasional, protokol kerja, skill lokal, dan spesialis domain untuk pengembangan **HarnesBoard v2** (`project/v2/web/` dan `project/v2/harness/`) menggunakan papan NeoKanban **"HarnesBoard v2"** (`cmxlxfv2b009fvap9nkr8gu9s`).

---

## 1. Aturan Emas & Kebiasaan Utama

1. **BACA `docs/HANDOFF.md` & `docs/context/INDEX.md` DI AWAL SESI**:
   - Pulihkan state kerja aktif dan rujuk 10 Core Docs + 8 `feature-*.md` sebelum bertindak.
2. **PAHAMI DULU & KLARIFIKASI INTERAKTIF (`ask_question`)**:
   - Telusuri spesifikasi di `docs/context/` dan kode di `web/` / `harness/` terlebih dahulu; gunakan `ask_question` bila ada keputusan desain atau trade-off yang belum tertulis di spesifikasi.
3. **UI-FIRST PREVIEW & DESIGN SYSTEM MONOKROM + ORANYE**:
   - Acuan tunggal visual: `docs/context/DESIGN_SYSTEM.md`, `docs/context/token-design.json`, dan `docs/ui/` (`tokens.css`, `template-*.html`, `page-*.html`).
   - Estetika wajib: monokrom (`#FFFFFF`/`#FAFAFA`/`#E4E4E7`/`#09090B`) + aksen oranye (`#F97316`/`#EA580C`) secara hemat, hairline `1px`, font `Geist` & `Geist Mono`, ikon SVG datar monokrom.
4. **KONVENSI KETAT (`CONVENTIONS.md`) & KEAMANAN (`SECURITY.md`)**:
   - TypeScript `strict: true` + `noUncheckedIndexedAccess: true`, tanpa `any`, validasi Zod bersama untuk REST API & Remote MCP (`/api/mcp`).
   - Logika bisnis inti (*Review Gate*, auto-link pin UI → `To Do`, *Trace Log*, autentikasi PAT SHA-256) diletakkan di `web/src/lib/` agar dipakai ulang oleh REST API & MCP.
5. **LARANGAN AUTO-DONE & PRE-FLIGHT GATE**:
   - Agen hanya boleh memindahkan kartu hingga `Review` setelah `typecheck`, `lint`, dan `test` lulus 100% serta laporan mencantumkan bukti `file:line` nyata.
6. **SINGLE LIVING HANDOFF (`docs/HANDOFF.md`)**:
   - Update status pengerjaan hanya pada `docs/HANDOFF.md` tanpa membuat file log harian terpisah.

---

## 2. Inventaris Skill Lokal (`.agents/skills/`)

| Skill | Lokasi | Cakupan Utama pada HarnesBoard v2 |
| :--- | :--- | :--- |
| **`kanban-workflow`** | `.agents/skills/kanban-workflow/` | Siklus kartu NeoKanban, publikasi plan, Review Gate, dan living handoff. |
| **`engineering-discipline`** | `.agents/skills/engineering-discipline/` | TDD (Red-Green-Refactor), Next.js 16 + Prisma 6 + Zod strict, debugging sistematis. |
| **`ui-ux-governance`** | `.agents/skills/ui-ux-governance/` | Konsistensi `token-design.json`, preview `docs/ui/`, WCAG AA, dan sinkronisasi UI Studio. |
| **`ui-ux-pro-max`** | `.agents/skills/ui-ux-pro-max/` | Referensi design intelligence & micro-interaction 150–300ms saat perlu eksplorasi pola UI. |
| **`security-audit`** | `.agents/skills/security-audit/` | Audit PAT SHA-256 (`401`/`403`/`200`), JWT `hb_session`, RBAC, dan `iframe sandbox=""`. |
| **`agent-orchestration`** | `.agents/skills/agent-orchestration/` | Delegasi subagent paralel (`web/` vs `harness/`) dengan konteks bersih. |

---

## 3. Aturan Standar (`.agents/rules/`)

- **`workflow-rules.md`**: Protokol Context-First (`docs/context/feature-*.md`), 3-Stage Crew, Review Gate, Pre-Flight Gatekeeper, dan Living Handoff.
- **`code-quality.md`**: TDD, TypeScript strict tanpa `any`, Zod shared validators, Prisma singleton, Conventional Commits, dan YAGNI (11 model DB saja).
- **`ui-standards.md`**: Kepatuhan penuh pada `DESIGN_SYSTEM.md`, `token-design.json`, `docs/ui/`, `iframe sandbox=""`, dan 6 state interaktif.

---

## 4. Daftar Spesialis Domain (`.agents/specialists/`)

1. **`frontend-specialist`**: Next.js 16 App Router (Server Components default), React 19, Tailwind CSS v4, `@dnd-kit`, 4 tab workspace `/boards/[id]`.
2. **`backend-specialist`**: Next.js Route Handlers (`/api/*`), Remote MCP Server (`/api/mcp`, Streamable HTTP, 13 Core Tools), JWT `hb_session` & PAT SHA-256, `TraceLog`.
3. **`database-specialist`**: PostgreSQL 16 + Prisma ORM 6 (11 model inti `DATABASE.md`), migrasi & seed data pengujian.
4. **`ux-ui-pro-max`**: Implementasi estetika monokrom + aksen oranye, `Geist`/`Geist Mono`, preview HTML+CSS statis di `docs/ui/`, WCAG AA.
5. **`debugger-specialist`**: Root-cause analysis untuk bug Next.js, Prisma, MCP Streamable HTTP, dan CLI Harness.
6. **`qa-tester`**: Unit/integration test untuk *Review Gate*, PAT `401`/`403`/`200`, auto-versioning `ContextDoc`, pin UI → `To Do`, dan kalkulasi metrik *Trace Log*.
