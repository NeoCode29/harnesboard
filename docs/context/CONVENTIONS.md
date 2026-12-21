# Konvensi Kode & Proyek — HarnesBoard v2

> **Status:** Draft v2 (Menunggu Review)  
> **Cakupan:** Struktur folder `project/v2`, standar TypeScript/Next.js 16, penamaan, error handling, `TraceLog`, pengujian, dan Git  
> **Referensi Terkait:** `ARCHITECTURE.md`, `DATABASE.md`, `API.md`, `SECURITY.md`

---

## 1. Struktur Folder `project/v2`

```text
project/v2/
├── docs/
│   ├── context/                 # 1 folder datar Living Context (Core + feature-*.md)
│   └── ui/                      # Preview HTML + CSS statis (sinkron ke UI Studio)
├── web/                         # Aplikasi Next.js 16 + Remote MCP Server (/api/mcp)
│   ├── prisma/
│   │   ├── schema.prisma        # 11 model inti (PostgreSQL 16)
│   │   └── seed.ts              # Data awal opsional untuk pengembangan/pengujian
│   └── src/
│       ├── app/
│       │   ├── (auth)/          # /login, /register
│       │   ├── (dashboard)/     # /, /boards/[id], /settings
│       │   └── api/             # REST API & Remote MCP (/api/mcp)
│       ├── components/          # Komponen UI modular per fitur (kanban, context, ui-studio, trace)
│       ├── lib/                 # Prisma singleton, auth (JWT/PAT), review-gate, trace-log, validators (Zod)
│       └── types/               # Tipe TypeScript bersama
└── harness/                     # Agentic Harness v2 Lokal (CLI + template AGENTS.md + skills)
    ├── src/                     # CLI commands: init, sync, status, gate
    └── templates/
        ├── AGENTS.md            # Template protokol perilaku (< 100 baris)
        └── skills/              # 4 Local AI Skills (.agents/skills/)
```

---

## 2. Konvensi TypeScript & Validasi

1. **Strict Mode Wajib:** `tsconfig.json` wajib mengaktifkan `"strict": true` dan `"noUncheckedIndexedAccess": true`.
2. **Tanpa `any`:** Dilarang menggunakan `any` implisit maupun eksplisit; gunakan `unknown` + validasi **Zod** untuk data eksternal.
3. **Zod sebagai *Single Source of Truth*:** Skema validasi payload REST API dan argumen 13 tool MCP ditempatkan di `web/src/lib/validators/` dan dipakai bersama (tipe TypeScript diturunkan dengan `z.infer<typeof Schema>`).
4. **Prisma Singleton:** Koneksi Prisma wajib melalui `web/src/lib/prisma.ts` untuk mencegah kebocoran koneksi saat HMR Next.js.

---

## 3. Konvensi Next.js 16 App Router & UI

1. **Server Components Default:** Komponen halaman dan layout ditulis sebagai Server Component secara default. Tambahkan `'use client'` hanya pada komponen interaktif (drag-and-drop `@dnd-kit`, editor Living Context, canvas pin UI Studio, form interaktif).
2. **Pemisahan Logika Bisnis:** Route Handler (`route.ts`) hanya menangani autentikasi, validasi Zod, pemanggilan service di `src/lib/`, dan pemetaan respons HTTP. Aturan inti (*Review Gate*, auto-create kartu dari pin UI, perhitungan metrik *Trace Log*) diletakkan di `src/lib/` agar dapat dipakai ulang oleh REST API **dan** Remote MCP Server (`/api/mcp`).
3. **Styling:** Gunakan **Tailwind CSS v4** dengan token warna/tipografi konsisten dari `DESIGN_SYSTEM.md` dan `token-design.json`. Hindari inline style kecuali untuk koordinat dinamis pin revisi (`posX`, `posY`).

---

## 4. Konvensi Penamaan

| Elemen | Konvensi | Contoh |
| :--- | :--- | :--- |
| File komponen React | `PascalCase.tsx` | `KanbanBoard.tsx`, `ReviewChecklist.tsx` |
| File utilitas / service / CLI | `kebab-case.ts` | `review-gate.ts`, `trace-logger.ts` |
| Route API Next.js | `kebab-case` (plural resource) | `/api/boards/[id]/ui-pages` |
| Dokumen Core di `docs/context/` | `UPPER_SNAKE_CASE.md` (atau `token-design.json`) | `PRD.md`, `DESIGN_SYSTEM.md` |
| Dokumen Fitur di `docs/context/` | `feature-<slug>.md` (datar, tanpa subfolder) | `feature-review-gate.md` |
| `UiPage.path` | `/<route>` untuk `PAGE`, `template-<slug>` untuk `TEMPLATE` | `/login`, `template-kanban-card` |
| Prefix PAT & Cookie Sesi | `hb_pat_` & `hb_session` | `hb_pat_9f2a...`, `hb_session` |
| Nama Tool MCP | `snake_case` | `submit_context_report`, `resolve_ui_pin` |

---

## 5. Konvensi Error Handling & Pencatatan `TraceLog`

1. **Helper Respons API Terpusat (`src/lib/http.ts`):**
   Gunakan helper `ok(data, status?)` dan `fail(message, code, status, details?)` agar seluruh endpoint mengembalikan format JSON yang seragam.
2. **Domain Error Terstruktur:**
   Gunakan kelas error kustom (mis. `AppError(status, code, message)`) untuk pelanggaran aturan seperti `UNAUTHORIZED`, `FORBIDDEN`, `REVIEW_GATE_BLOCKED`, dan `OPEN_UI_PINS_REMAINING`.
3. **Pencatatan `TraceLog` Terpusat (`src/lib/trace-logger.ts`):**
   Setiap pemanggilan MCP (`MCP_CALL`), penarikan konteks (`CONTEXT_PULL`), pembuatan/penyelesaian pin (`UI_PIN`), dan pengiriman/verifikasi laporan (`CONTEXT_REPORT`) wajib dicatat lewat helper terpusat agar format `status`, `score`, dan `retryCount` konsisten untuk evaluasi A/B Testing.

---

## 6. Konvensi Pengujian & Pre-flight Gate

Sebelum kartu dipindah ke `Review`, seluruh perintah berikut harus lulus tanpa error:
- **Typecheck:** `npm run typecheck` (`tsc --noEmit`)
- **Lint:** `npm run lint`
- **Test:** `npm test` (prioritas unit/integration test pada: *Review Gate*, autentikasi PAT `401`/`403`/`200`, *upsert* `ContextDoc` + increment `version`, auto-link `UiAnnotation` → `Card` di `To Do`, dan kalkulasi *Context Adherence Score*).

---

## 7. Konvensi Git & Commit

Gunakan format **Conventional Commits** yang singkat dan jelas:
- `feat(web): implement review gate on move card endpoint`
- `feat(mcp): add 13 core tools on streamable http endpoint`
- `feat(harness): add bidirectional sync command for docs/context`
- `fix(ui-studio): auto-link new annotation pin to To Do column`
- `docs(context): add API, SECURITY, BEHAVIOR, and CONVENTIONS specs`
- `test(security): verify PAT 401, 403, and 200 authorization matrix`
