# HarnesBoard v2 — Master Implementation Plan

> Mengadopsi prinsip TELOS (*Target, Execution, Loop, Output, Standards*) dan alur **3-Stage Agent Crew** (*Planner → Worker → Checker*) yang selaras dengan 18 dokumen Living Context di `docs/context/` serta 17 artefak preview di `docs/ui/`.

**Goal:** Membangun aplikasi **Web HarnesBoard v2** (`web/` — Next.js 16, React 19, Prisma 6, PostgreSQL 16, Remote MCP `/api/mcp` 13 Core Tools) dan **Agentic Harness v2 Lokal** (`harness/` — CLI `init`/`sync`/`status`/`gate`, `AGENTS.md`, 4 Local AI Skills) secara bertahap, teruji, dan siap dipakai untuk evaluasi empiris A/B Testing & SUS.  
**Specialists Involved:** `database-specialist`, `backend-specialist`, `frontend-specialist`, `ux-ui-pro-max`, `qa-tester`  
**Board NeoKanban:** `HarnesBoard v2` (`cmxlxfv2b009fvap9nkr8gu9s`)  
**Target Branch:** `feat/harnesboard-v2-foundation` (dilanjutkan per fase/modul)

---

## 1. TELOS Intent Alignment

- **Current State (Kondisi Saat Ini):**
  - Seluruh spesifikasi `docs/context/` (10 Core Docs + 8 `feature-*.md`) dan preview UI Studio `docs/ui/` (9 komponen modular + 8 halaman + `tokens.css`) sudah lengkap dan tersinkronisasi ke board NeoKanban `HarnesBoard v2`.
  - Folder implementasi `project/v2/web/` dan `project/v2/harness/` belum dibangun.
- **Ideal State (Target Selesai):**
  - Aplikasi `web/` berjalan stabil dengan 4 rute (`/login`, `/register`, `/`, `/boards/[id]` 4 tab, `/settings`), 11 model PostgreSQL via Prisma 6, *Review Gate* backend-enforced, *Living Context Hub* auto-versioning, *UI Studio* `<iframe sandbox="" />` dengan Pin Revisi → `To Do`, *Trace Log* 4 metrik KPI, dan *Remote MCP Server* (`/api/mcp`, 13 Core Tools, PAT SHA-256 *Zero Trust*).
  - Utilitas `harness/` berjalan mandiri dengan 4 perintah CLI (`init`, `sync`, `status`, `gate`), template `AGENTS.md` (< 100 baris), dan 4 Local AI Skills.
- **Falsifiable Verification Criteria (Bukti Bebas Asumsi):**
  - [ ] `npm run typecheck` (`tsc --noEmit` strict + `noUncheckedIndexedAccess`) lulus 0 error di `web/` dan `harness/`
  - [ ] `npm run lint` dan `npm test` (unit + integration test) lulus 100%
  - [ ] Matriks keamanan PAT (`401` invalid/revoked, `403` non-member + `TraceLog DENIED`, `200` member + `TraceLog SUCCESS`) terverifikasi otomatis
  - [ ] *Review Gate* (`422` tanpa laporan, `422` AI ke `Done`, `422` pin UI `OPEN`) dan sanitasi XSS UI Studio terverifikasi otomatis
  - [ ] Seluruh halaman UI sesuai `DESIGN_SYSTEM.md` (monokrom + aksen oranye `#F97316`, hairline `1px`, `Geist`/`Geist Mono`)

---

## 2. Global Constraints & Guardrails
- **Context-First:** Setiap task wajib merujuk dokumen `docs/context/feature-*.md`, `DATABASE.md`, `API.md`, `SECURITY.md`, dan `CONVENTIONS.md` terkait.
- **Shared Business Logic:** Aturan inti (*Review Gate*, auto-link pin UI → `To Do`, auto-versioning `ContextDoc`, pencatatan `TraceLog`) diletakkan di `web/src/lib/` agar dipakai bersama oleh REST API dan Remote MCP (`/api/mcp`).
- **No Scope Creep (`PRD.md` §6):** Tetap pada **11 model DB**, tanpa tabel Skill/SkillFile di Web DB, tanpa Vercel AI SDK, tanpa regex validator kaku.
- **Safe Review Gate (Never Auto-Done):** Agen berhenti di kolom `Review` dengan bukti `file:line` & hasil test nyata. Pemindahan ke `Done` hanya oleh Human Reviewer.

---

## 3. Tasks Breakdown (10 Tasks · 4 Fase)

### Task 1: Project Foundation — Next.js 16, Prisma 6 (11 Models), PostgreSQL 16 & Shared Core Libs

**Agent:** `database-specialist` (Worker) | **Checker:** `qa-tester`  
**Priority:** URGENT  
**Context:** `ARCHITECTURE.md`, `DATABASE.md`, `CONVENTIONS.md`, `DESIGN_SYSTEM.md`

**Files:**
- Create: `web/package.json`, `web/tsconfig.json`, `web/docker-compose.yml`, `web/.env.example`
- Create: `web/prisma/schema.prisma`, `web/prisma/seed.ts`
- Create: `web/src/lib/prisma.ts`, `web/src/lib/http.ts`, `web/src/lib/trace-logger.ts`
- Create: `web/src/app/layout.tsx`, `web/src/app/globals.css` (Tailwind v4 + token `DESIGN_SYSTEM.md` + `Geist`/`Geist Mono`)
- Test: `web/tests/foundation/http-and-db.test.ts`

**Steps:**
- [ ] **Step 1:** Inisialisasi proyek Next.js 16 (`web/`) dengan React 19, TypeScript `strict` + `noUncheckedIndexedAccess`, Tailwind CSS v4, Vitest, dan Docker Compose PostgreSQL 16
- [ ] **Step 2:** Tulis `prisma/schema.prisma` (tepat 11 model inti + 8 enum sesuai `DATABASE.md`) dan jalankan migrasi awal + `prisma/seed.ts`
- [ ] **Step 3:** Implementasikan `src/lib/prisma.ts` (singleton), `src/lib/http.ts` (`ok`, `fail`, `AppError`), dan `src/lib/trace-logger.ts` (*append-only* helper)
- [ ] **Step 4:** Pasang font `Geist` + `Geist Mono` dan CSS variables monokrom + oranye di `globals.css` serta verifikasi `typecheck`, `lint`, dan unit test lulus 100%

---

### Task 2: Auth (`hb_session` JWT), PAT Zero Trust (SHA-256) & Pages `/login`, `/register`, `/settings`

**Agent:** `backend-specialist` (Worker) | **Checker:** `qa-tester`  
**Priority:** URGENT  
**Context:** `feature-auth-pat.md`, `SECURITY.md`, `API.md`, `docs/ui/page-login.html`, `docs/ui/page-register.html`, `docs/ui/page-settings.html`

**Files:**
- Create: `web/src/lib/auth/session.ts`, `web/src/lib/auth/pat.ts`, `web/src/lib/auth/rbac.ts`
- Create: `web/src/lib/validators/auth.ts`
- Create: `web/src/app/api/auth/register/route.ts`, `login/route.ts`, `logout/route.ts`, `me/route.ts`
- Create: `web/src/app/api/tokens/route.ts`, `web/src/app/api/tokens/[id]/route.ts`
- Create: `web/src/app/(auth)/login/page.tsx`, `register/page.tsx`, `web/src/app/(dashboard)/settings/page.tsx`
- Test: `web/tests/auth/pat-and-session.test.ts`

**Steps:**
- [ ] **Step 1 (RED):** Tulis test untuk registrasi/login `bcryptjs` + JWT `hb_session`, pembuatan PAT SHA-256 (`hb_pat_...`), pencabutan instan → `401`, dan RBAC guard (`401`/`403`/`200`)
- [ ] **Step 2 (GREEN):** Implementasikan `session.ts`, `pat.ts`, `rbac.ts`, Zod validators, serta seluruh Route Handlers `/api/auth/*` dan `/api/tokens/*`
- [ ] **Step 3 (UI):** Bangun halaman `/login`, `/register`, dan `/settings` (tampilkan raw PAT hanya sekali + modal konfirmasi cabut token) sesuai preview `docs/ui/`
- [ ] **Step 4 (CHECK):** Jalankan `typecheck`, `lint`, `test` dan audit `SECURITY.md` (tidak ada `passwordHash`/plaintext PAT bocor)

---

### Task 3: Dashboard Boards (`/`) & Manajemen Anggota Board (RBAC)

**Agent:** `frontend-specialist` (Worker) | **Checker:** `qa-tester`  
**Priority:** HIGH  
**Context:** `feature-board-members.md`, `API.md`, `docs/ui/page-dashboard.html`, `docs/ui/template-modals-dialogs.html`

**Files:**
- Create: `web/src/lib/validators/board.ts`, `web/src/lib/services/board-service.ts`
- Create: `web/src/app/api/boards/route.ts`, `web/src/app/api/boards/[id]/route.ts`
- Create: `web/src/app/api/boards/[id]/members/route.ts`, `web/src/app/api/boards/[id]/members/[userId]/route.ts`
- Create: `web/src/app/(dashboard)/page.tsx`, `web/src/components/dashboard/BoardGrid.tsx`, `CreateBoardModal.tsx`, `MembersModal.tsx`
- Test: `web/tests/boards/board-members.test.ts`

**Steps:**
- [ ] **Step 1 (RED):** Tulis test pembuatan board (otomatis 5 kolom tetap `Backlog`–`Done`, `ContextDoc` kosong) dan RBAC member (`OWNER` vs `COLLABORATOR` vs non-member `403`)
- [ ] **Step 2 (GREEN):** Implementasikan `board-service.ts` dan Route Handlers `/api/boards/*` serta `/members/*`
- [ ] **Step 3 (UI):** Bangun Dashboard `/` dengan grid kartu board, modal Buat Board Baru, dan modal Kelola Anggota Board sesuai `page-dashboard.html`
- [ ] **Step 4 (CHECK):** Jalankan `typecheck`, `lint`, dan integration test RBAC board lulus 100%

---

### Task 4: Tab 1 — Kanban Engine (`@dnd-kit`), Card Task Detail Dialog & Review Gate

**Agent:** `backend-specialist` & `frontend-specialist` (Worker) | **Checker:** `qa-tester`  
**Priority:** URGENT  
**Context:** `feature-kanban-review-gate.md`, `BEHAVIOR.md`, `docs/ui/page-board-workspace.html`, `docs/ui/template-card-task-dialog.html`

**Files:**
- Create: `web/src/lib/validators/card.ts`, `web/src/lib/services/review-gate.ts`
- Create: `web/src/app/api/boards/[id]/cards/route.ts`, `web/src/app/api/cards/[cardId]/route.ts`, `move/route.ts`, `report/route.ts`, `report/verify/route.ts`, `comments/route.ts`
- Create: `web/src/app/(dashboard)/boards/[id]/page.tsx`, `web/src/components/workspace/WorkspaceShell.tsx`
- Create: `web/src/components/kanban/KanbanBoard.tsx`, `KanbanCard.tsx`, `CardTaskDialog.tsx`, `ReviewChecklist.tsx`
- Test: `web/tests/kanban/review-gate.test.ts`

**Steps:**
- [ ] **Step 1 (RED):** Tulis unit & integration test *Review Gate*: tolak `→ Review` saat `NONE`/`REJECTED` (`422`), tolak AI ke `Done` (`422`), tolak `→ Done` saat belum `VERIFIED` atau ada pin `OPEN` (`422`), verifikasi human-only (`hb_session`), kalkulasi `score` & `revisionCount`
- [ ] **Step 2 (GREEN):** Implementasikan `review-gate.ts` (shared service) dan seluruh endpoint `/api/cards/*` dengan pencatatan otomatis `TraceLog` (`CONTEXT_REPORT`)
- [ ] **Step 3 (UI):** Bangun Workspace 4-Tab shell `/boards/[id]`, papan Kanban 5 kolom (`@dnd-kit`), drawer verifikasi, dan **Card Task Detail Dialog** 2-kolom sesuai `template-card-task-dialog.html`
- [ ] **Step 4 (CHECK):** Verifikasi seluruh skenario uji `feature-kanban-review-gate.md` + `typecheck`/`lint`/`test`

---

### Task 5: Tab 2 — Living Context Hub (Flat Docs, Auto-Versioning & `OUTDATED` Detection)

**Agent:** `backend-specialist` & `frontend-specialist` (Worker) | **Checker:** `qa-tester`  
**Priority:** HIGH  
**Context:** `feature-living-context.md`, `SECURITY.md`, `docs/ui/page-living-context.html`

**Files:**
- Create: `web/src/lib/validators/context.ts`, `web/src/lib/services/context-hub.ts`
- Create: `web/src/app/api/boards/[id]/context/route.ts`, `web/src/app/api/boards/[id]/context/[fileName]/route.ts`
- Create: `web/src/components/context/LivingContextTab.tsx`, `ContextEditor.tsx`
- Test: `web/tests/context/living-context.test.ts`

**Steps:**
- [ ] **Step 1 (RED):** Tulis test upsert `ContextDoc` (`version` 1 → 2 atomik), deteksi `OUTDATED` (`?localVersion=1` vs server `v2` → `TraceLog CONTEXT_PULL/OUTDATED`), dan blokir path traversal (`../secret.md` → `400`)
- [ ] **Step 2 (GREEN):** Implementasikan `context-hub.ts` (shared service) dan Route Handlers `/api/boards/[id]/context/*`
- [ ] **Step 3 (UI):** Bangun Tab 2 Living Context Hub (sidebar flat `CORE`/`FEATURE`, editor Markdown + preview, badge versi `vN`, empty state) sesuai `page-living-context.html`
- [ ] **Step 4 (CHECK):** Verifikasi seluruh skenario uji `feature-living-context.md` + `typecheck`/`lint`/`test`

---

### Task 6: Tab 3 — UI Studio Sandbox (`iframe sandbox=""`) & Pin Revisi → `To Do`

**Agent:** `backend-specialist` & `frontend-specialist` (Worker) | **Checker:** `qa-tester`  
**Priority:** HIGH  
**Context:** `feature-ui-studio.md`, `SECURITY.md`, `docs/ui/page-ui-studio.html`

**Files:**
- Create: `web/src/lib/validators/ui-studio.ts`, `web/src/lib/services/ui-studio.ts`, `web/src/lib/sanitize-html.ts`
- Create: `web/src/app/api/boards/[id]/ui-pages/route.ts`, `[pageId]/route.ts`, `[pageId]/annotations/route.ts`
- Create: `web/src/app/api/annotations/[pinId]/route.ts`
- Create: `web/src/components/ui-studio/UiStudioTab.tsx`, `SandboxCanvas.tsx`, `PinOverlay.tsx`
- Test: `web/tests/ui-studio/ui-studio-pins.test.ts`

**Steps:**
- [ ] **Step 1 (RED):** Tulis test idempotent upsert `(boardId, path)`, sanitasi `<script>`/`on*`/`javascript:`, transaksi atomik Pin Revisi → auto-create `Card` di kolom `To Do` + `TraceLog UI_PIN/OPEN`, dan resolve pin → `RESOLVED`
- [ ] **Step 2 (GREEN):** Implementasikan `sanitize-html.ts`, `ui-studio.ts` (shared service), dan endpoint `/ui-pages/*` + `/annotations/[pinId]`
- [ ] **Step 3 (UI):** Bangun Tab 3 UI Studio (`PAGE`/`TEMPLATE` switcher, `<iframe sandbox="" srcDoc={...} />`, klik titik `(posX, posY)` untuk pasang pin oranye, sidebar daftar pin terhubung ke kartu) sesuai `page-ui-studio.html`
- [ ] **Step 4 (CHECK):** Verifikasi mitigasi XSS & alur Pin Revisi → `To Do` → `RESOLVED` → `Done`

---

### Task 7: Tab 4 — Trace Log Engine & 4 Metrik Evaluasi Empiris

**Agent:** `backend-specialist` & `frontend-specialist` (Worker) | **Checker:** `qa-tester`  
**Priority:** HIGH  
**Context:** `feature-trace-log.md`, `API.md`, `docs/ui/page-trace-log.html`, `docs/ui/template-kpi-metrics.html`

**Files:**
- Create: `web/src/lib/services/trace-metrics.ts`
- Create: `web/src/app/api/boards/[id]/trace-logs/route.ts`
- Create: `web/src/components/trace/TraceLogTab.tsx`, `KpiMetricsGrid.tsx`, `TraceLogTable.tsx`
- Test: `web/tests/trace/trace-metrics.test.ts`

**Steps:**
- [ ] **Step 1 (RED):** Tulis test agregasi 4 KPI (*Context Adherence Score %*, *Total Revisi*, *MCP Call Success/Denied*, *UI Pins Open/Resolved*), filter `?category=&status=&cardId=`, dan sifat *append-only*
- [ ] **Step 2 (GREEN):** Implementasikan `trace-metrics.ts` dan endpoint `GET /api/boards/[id]/trace-logs`
- [ ] **Step 3 (UI):** Bangun Tab 4 Trace Log (4 kartu KPI monokrom + oranye, bar filter kategori/status, tabel kronologis `Waktu`, `Kategori`, `Pelaku`, `Kartu`, `Status`, `Skor/Revisi`, `Detail`) sesuai `page-trace-log.html`
- [ ] **Step 4 (CHECK):** Verifikasi kalkulasi metrik akurat terhadap data log dari Kanban, Context, UI Studio, dan MCP

---

### Task 8: Remote MCP Server (`/api/mcp` — Streamable HTTP, 13 Core Tools)

**Agent:** `backend-specialist` (Worker) | **Checker:** `qa-tester`  
**Priority:** URGENT  
**Context:** `feature-remote-mcp.md`, `API.md`, `SECURITY.md`, `BEHAVIOR.md`

**Files:**
- Create: `web/src/lib/mcp/server.ts`, `web/src/lib/mcp/tools.ts`
- Create: `web/src/app/api/mcp/route.ts`
- Test: `web/tests/mcp/remote-mcp.test.ts`

**Steps:**
- [ ] **Step 1 (RED):** Tulis test matriks keamanan `/api/mcp` (`401` tanpa/salah PAT, `403` non-member + `TraceLog MCP_CALL/DENIED`, `200` member + `MCP_CALL/SUCCESS`), `move_card` ke `Done` → `422`, dan eksekusi seluruh 13 Core Tools
- [ ] **Step 2 (GREEN):** Implementasikan Remote MCP Server (*Streamable HTTP* `@modelcontextprotocol/sdk`) yang mendelegasikan seluruh 13 tools ke shared services di `web/src/lib/services/` dengan validasi Zod ketat
- [ ] **Step 3 (REFACTOR):** Pastikan error MCP terstruktur (tanpa stack trace internal), `lastUsedAt` PAT diperbarui, dan tidak ada tool verifikasi laporan diekspos (*Separation of Duties*)
- [ ] **Step 4 (CHECK):** Jalankan full test suite MCP + uji koneksi manual dari MCP client lokal

---

### Task 9: Agentic Harness v2 Lokal (`project/v2/harness/` — CLI + `AGENTS.md` + 4 Local AI Skills)

**Agent:** `backend-specialist` (Worker) | **Checker:** `qa-tester`  
**Priority:** HIGH  
**Context:** `feature-harness-cli.md`, `BEHAVIOR.md`, `ARCHITECTURE.md`, `CONVENTIONS.md`

**Files:**
- Create: `harness/package.json`, `harness/tsconfig.json`
- Create: `harness/src/cli.ts`, `harness/src/api-client.ts`, `harness/src/commands/init.ts`, `sync.ts`, `status.ts`, `gate.ts`
- Create: `harness/templates/AGENTS.md` (< 100 baris)
- Create: `harness/templates/skills/kanban-workflow/SKILL.md`, `ui-ux-designer/SKILL.md`, `engineering-discipline/SKILL.md`, `security-audit/SKILL.md`
- Test: `harness/tests/harness-cli.test.ts`

**Steps:**
- [ ] **Step 1 (RED):** Tulis test untuk `init` (cek `AGENTS.md` < 100 baris & 4 folder skill), `sync --push`/`--pull`/`--ui`, `status` (deteksi `OUTDATED`), dan `gate <cardId>` (exit code non-zero bila test gagal / pin `OPEN`)
- [ ] **Step 2 (GREEN):** Implementasikan CLI Harness v2 dengan TypeScript (`tsx`) + Node.js native `fetch` (tanpa dependensi berat, seluruh request memakai Bearer PAT)
- [ ] **Step 3 (TEMPLATES):** Susun template `AGENTS.md` (< 100 baris) dan 4 Local AI Skills (`kanban-workflow`, `ui-ux-designer`, `engineering-discipline`, `security-audit`) sesuai `BEHAVIOR.md`
- [ ] **Step 4 (CHECK):** Jalankan `typecheck`, `lint`, dan uji end-to-end `harness init` → `sync` → `status` → `gate` terhadap server `web/` lokal

---

### Task 10: Integrasi End-to-End, Audit Keamanan & Kesiapan Evaluasi A/B Testing

**Agent:** `qa-tester` (Worker) | **Checker:** `backend-specialist`  
**Priority:** HIGH  
**Context:** `PRD.md`, `SECURITY.md`, `feature-trace-log.md`, `Rancangan_Pengujian_HarnesBoard.md`

**Files:**
- Create: `web/tests/e2e/full-workflow.test.ts`, `web/tests/security/pat-and-xss-audit.test.ts`
- Modify: `web/prisma/seed.ts` (skenario siap demo tim 4 developer PT Ikhlas Cipta Teknologi)
- Modify: `docs/HANDOFF.md`

**Steps:**
- [ ] **Step 1:** Jalankan alur end-to-end lengkap: Login → Create Board → `harness init` + `sync --push` → AI `push_ui_page` → Human pasang Pin Revisi (auto `To Do`) → AI perbaiki + `resolve_ui_pin` → `harness gate` → `submit_context_report` → `move_card("Review")` → Human verifikasi checklist → `Done`
- [ ] **Step 2:** Jalankan audit keamanan penuh (`401`/`403`/`200` PAT matrix, XSS UI Studio, path traversal `ContextDoc`, *Separation of Duties*, `npm audit`)
- [ ] **Step 3:** Verifikasi 4 kartu metrik & tabel kronologis di Tab 4 Trace Log mencerminkan angka eksak dari alur uji
- [ ] **Step 4:** Perbarui `docs/HANDOFF.md` dengan ringkasan hasil build, test coverage, dan panduan menjalankan demo lokal
