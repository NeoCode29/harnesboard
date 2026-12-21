# HarnesBoard v2 — Production Readiness Plan

> **Tujuan Dokumen:** Panduan implementasi lengkap, terstruktur, dan *self-contained* untuk membawa **HarnesBoard v2** (`web/` + `harness/`) dari kondisi siap demo lokal menjadi siap **Production (Go-Live)**.  
> **Dibuat:** 2026-12-19  
> **Lokasi Repositori:** `C:\Users\kresna\Documents\Assstent Management\Tugas Akhir\project\v2`  
> **Board NeoKanban Terkait:** `HarnesBoard v2` (`cmxlxfv2b009fvap9nkr8gu9s`)  
> **Status Dokumen:** Active Plan (siap dieksekusi bertahap per fase)

---

## 1. Snapshot Baseline Audit (2026-12-19)

Hasil verifikasi langsung pada workspace `project/v2` sebelum pekerjaan hardening dimulai:

| Komponen | Pemeriksaan | Hasil Baseline |
| :--- | :--- | :--- |
| **`web/` (Next.js 16 + Prisma 6)** | `npm run typecheck` (`tsc --noEmit`) | **0 error** |
| **`web/`** | `npm run lint` (`eslint .`) | **0 error** |
| **`web/`** | `npm test` (`vitest run`) | **50/50 passed** (10 file test, seluruhnya menggunakan `vi.mock("@/lib/prisma")`) |
| **`web/`** | `npm audit --omit=dev` | **5 High** (`zod < 4.6.6`, `deepmerge-ts < 8.0.0`, `effect <= 3.22.0` via `@prisma/config`) |
| **`web/`** | `npm audit` (termasuk devDeps) | **8 vulnerabilities** (1 Moderate, 5 High, 2 Critical di `tinypool` / `vitest`) |
| **`harness/` (CLI v2)** | `npm run typecheck` (`tsc --noEmit`) | **0 error** |
| **`harness/`** | `npm test` (`vitest run`) | **4/4 passed** (1 file test: `tests/harness-cli.test.ts`) |
| **`harness/`** | `npm audit` (devDeps) | **3 vulnerabilities** (1 Moderate `@vitest/mocker`, 2 Critical `tinypool` / `vitest`) |
| **Database & Migrasi** | `web/prisma/` | Hanya ada `schema.prisma` (11 model) & `seed.ts`; **belum ada `prisma/migrations/`** |
| **Deployment & Runtime** | `web/` & root `project/v2/` | Belum ada `Dockerfile`, belum ada `output: "standalone"`, `docker-compose.yml` hanya dev DB (password hardcoded, port `5433` terekspos), `/api/health` masih statis tanpa cek DB |
| **Security Hardening** | `web/next.config.ts` & API | Belum ada HTTP Security Headers / CSP, belum ada rate limiter, dan ada celah IDOR `cardId` lintas board pada `createUiAnnotation` |
| **Frontend Resilience** | `web/src/app/` | Belum ada `error.tsx`, `global-error.tsx`, `not-found.tsx`, dan `loading.tsx` |
| **Git & CI/CD** | `project/v2/` | Belum diinisialisasi sebagai Git repository (`fatal: not a git repository`) dan belum ada CI workflow |

---

## 2. Panduan Resume Antar-Sesi (Anti Hilang Arah / Context Limit Protocol)

Dokumen ini dirancang agar setiap sesi baru (meski *context window* sebelumnya sudah penuh/terkompresi) dapat langsung melanjutkan tepat dari titik terakhir tanpa mengulang investigasi:

1. **Baca 2 Dokumen Wajib di Awal Sesi:**
   - Dokumen plan ini (`docs/plans/2026-12-19-production-readiness-plan.md`).
   - Status sesi terakhir di `docs/HANDOFF.md`.
2. **Cek Tabel Progress Tracker (§4):**
   - Cari baris pertama dengan status `[ ] PENDING` (atau `[~] IN_PROGRESS`).
   - Jangan melompati fase P0 yang belum selesai kecuali dinyatakan eksplisit.
3. **Batasi Scope Per Sesi:**
   - Kerjakan **1 fase** atau **1–2 task** per sesi agar tetap fokus dan mudah diverifikasi.
4. **Verifikasi Wajib Setelah Setiap Task/Fase:**
   - Jalankan `npm run typecheck`, `npm run lint`, dan `npm test` (di `web/` dan/atau `harness/`).
5. **Perbarui Tracker Sebelum Sesi Berakhir:**
   - Ubah status checkbox `[ ] PENDING` → `[x] DONE` pada **Progress Tracker** dan detail task terkait di dokumen ini.
   - Catat ringkasan hasil + bukti file/test ke `docs/HANDOFF.md`.

---

## 3. TELOS Intent Alignment & Guardrails Tetap

- **Target Ideal:** HarnesBoard v2 berjalan aman di lingkungan production dengan container Docker non-root, PostgreSQL migrasi berversi, proteksi API penuh (anti-IDOR, rate limiting, security headers/CSP, error handling terstruktur, transaksi atomik), CLI Harness ter-compile, serta teruji *end-to-end* langsung terhadap PostgreSQL 16 nyata.
- **Guardrails Non-Negotiable (Tidak Boleh Dilanggar):**
  1. **Tetap 11 Model Inti Prisma** di `web/prisma/schema.prisma` (dilarang menambah tabel `Skill`/`SkillFile` atau scope creep di luar v2).
  2. **PAT Zero Trust & Separation of Duties:** Token `hb_pat_...` tetap di-hash SHA-256; endpoint manajemen PAT (`/api/tokens`), modifikasi board, dan verifikasi report (`/api/cards/[cardId]/report/verify`) tetap `allowPat: false`; AI tetap dilarang memindahkan kartu ke `Done` (`422 AI_CANNOT_MARK_DONE`).
  3. **UI Studio Sandbox:** Tetap menggunakan `<iframe sandbox="" srcDoc={...} />` tanpa `allow-scripts` maupun `allow-same-origin`.
  4. **Design System:** Komponen error/not-found/loading baru wajib mengikuti `DESIGN_SYSTEM.md` (palet monokrom `#FFFFFF`/`#FAFAFA`/`#09090B`, hairline `1px solid #E4E4E7`, aksen oranye `#F97316`/`#C2410C`, tipografi `Geist` + `Geist Mono`).
  5. **TypeScript Strict:** Tetap mematuhi `strict: true` dan `noUncheckedIndexedAccess: true` di `web/` dan `harness/`.

---

## 4. Progress Tracker (6 Fase · 13 Tasks)

| Fase | Task ID | Judul Task | Prioritas | Target File Utama | Status |
| :--- | :--- | :--- | :---: | :--- | :--- |
| **Fase 1** | **1.1** | Tutup Celah IDOR Cross-Board Card Linking (`createUiAnnotation`) | **P0** | `web/src/lib/services/ui-studio.ts` | `[x] DONE` |
| **Fase 1** | **1.2** | Rate Limiting untuk Auth (`/login`, `/register`) & Remote MCP (`/api/mcp`) | **P0** | `web/src/lib/rate-limit.ts`, `web/src/lib/http.ts`, route handlers | `[x] DONE` |
| **Fase 1** | **1.3** | HTTP Security Headers, CSP & `output: "standalone"` | **P0** | `web/next.config.ts`, `web/tests/security/headers.test.ts` | `[x] DONE` |
| **Fase 1** | **1.4** | Perkuat Sanitasi HTML & CSS UI Studio (Defense-in-Depth) | **P1** | `web/src/lib/sanitize-html.ts` | `[x] DONE` |
| **Fase 2** | **2.1** | Penanganan Malformed JSON & Prisma Error Codes di `http.ts` | **P0** | `web/src/lib/http.ts` | `[x] DONE` |
| **Fase 2** | **2.2** | Transaksi Atomik pada `verifyContextReport` & `updateUiAnnotationStatus` | **P1** | `web/src/lib/services/review-gate.ts`, `web/src/lib/services/ui-studio.ts` | `[x] DONE` |
| **Fase 2** | **2.3** | Real Database Health Check di `/api/health` | **P0** | `web/src/app/api/health/route.ts` | `[x] DONE` |
| **Fase 3** | **3.1** | Prisma Migration History (`migrations/`) & Production Seed Guard | **P0** | `web/prisma/migrations/`, `web/prisma/seed.ts`, `web/package.json` | `[x] DONE` |
| **Fase 3** | **3.2** | Patch Kerentanan Dependensi (`npm audit`) | **P0** | `web/package.json`, `harness/package.json`, lockfiles | `[x] DONE` |
| **Fase 4** | **4.1** | Multi-Stage `Dockerfile`, `.dockerignore` & `docker-compose.prod.yml` | **P0** | `web/Dockerfile`, `web/.dockerignore`, `docker-compose.prod.yml` | `[x] DONE` |
| **Fase 4** | **4.2** | Error Boundaries & Loading UI di Next.js App Router | **P1** | `web/src/app/error.tsx`, `global-error.tsx`, `not-found.tsx`, `loading.tsx` | `[x] DONE` |
| **Fase 5** | **5.1** | Build Pipeline Distribusi & Error Resilience untuk `harness/` | **P1** | `harness/tsconfig.build.json`, `harness/package.json`, `harness/src/api-client.ts` | `[x] DONE` |
| **Fase 6** | **6.1** | Integration Test Suite Melawan PostgreSQL 16 Nyata | **P0** | `web/vitest.integration.config.ts`, `web/tests/integration/postgres-e2e.test.ts` | `[x] DONE` |
| **Fase 6** | **6.2** | Inisialisasi Git Repository, `.gitignore` Ketat & GitHub Actions CI | **P0** | `.gitignore`, `.github/workflows/ci.yml` | `[x] DONE` |
| **Fase 6** | **6.3** | Checklist Verifikasi Akhir & Go-Live | **P0** | `docs/HANDOFF.md`, environment produksi | `[~] READY_FOR_DEPLOY` |

*(Catatan: Total 15 item task terstruktur dalam 6 fase).*

---

## 5. Rincian Teknis Lengkap Per Fase

---

### FASE 1 — Security Hardening (`P0` / `P1`)

#### Task 1.1: Tutup Celah IDOR Cross-Board Card Linking pada `createUiAnnotation` (`P0`)
- **Masalah Saat Ini:**
  Di `web/src/lib/services/ui-studio.ts` (baris 188–243), saat `input.cardId` dikirim pada `POST /api/boards/[id]/ui-pages/[pageId]/annotations`, fungsi langsung memakai `linkedCardId = input.cardId` tanpa memverifikasi apakah kartu tersebut benar-benar milik `boardId` yang sedang diakses. User/AI yang merupakan anggota Board A bisa menautkan pin ke kartu milik Board B (atau memicu error foreign key `500` jika `cardId` tidak valid).
- **Perubahan Eksak:**
  1. Di `web/src/lib/services/ui-studio.ts` dalam `prisma.$transaction(async (tx) => { ... })`:
     - Jika `input.cardId` bernilai truthy, jalankan:
       ```ts
       const existingCard = await tx.card.findFirst({
         where: {
           id: input.cardId,
           column: { boardId },
         },
         select: { id: true },
       });
       if (!existingCard) {
         throw new AppError(
           404,
           "NOT_FOUND",
           "Kartu tidak ditemukan pada board ini."
         );
       }
       ```
     - Jika `input.cardId` tidak diberikan, pertahankan perilaku auto-create kartu baru di kolom `To Do`.
- **Verifikasi & Tes:**
  - Tambah unit test di `web/tests/ui-studio/ui-studio-pins.test.ts`:
    - Kasus 1: `createUiAnnotation` dengan `cardId` yang tidak ditemukan / milik board lain → melempar `AppError` status `404` (`NOT_FOUND`), dan `tx.uiAnnotation.create` tidak dipanggil.
    - Kasus 2: `createUiAnnotation` dengan `cardId` milik `boardId` yang sama → berhasil (`201`) dan menautkan `cardId`.

---

#### Task 1.2: Implementasi Rate Limiting untuk Auth & Remote MCP (`P0`)
- **Masalah Saat Ini:**
  Endpoint `POST /api/auth/login`, `POST /api/auth/register`, dan `POST /api/mcp` tidak memiliki pembatasan laju permintaan, sehingga rentan *brute-force* password, spam registrasi akun, dan *flooding* `TraceLog` / koneksi DB.
- **Perubahan Eksak:**
  1. **Buat `web/src/lib/rate-limit.ts`:**
     - Definisikan interface `RateLimitStore` (`consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult>`) agar di masa depan bisa di-swap ke Redis tanpa mengubah route handler.
     - Implementasikan `InMemorySlidingWindowStore` (atau fixed-window dengan bucket cleanup berkala setiap N pemanggilan / saat size > 10.000 agar tidak terjadi memory leak).
     - Ekspor tipe `RateLimitResult`:
       `{ allowed: boolean; limit: number; remaining: number; resetAt: number; retryAfterSeconds: number }`.
     - Ekspor helper `getClientIp(request: NextRequest): string` yang membaca `x-forwarded-for` (ambil IP pertama sebelum koma), `x-real-ip`, lalu fallback `"127.0.0.1"`.
     - Ekspor helper `resetRateLimitStore(): void` khusus untuk isolasi unit test.
  2. **Perbarui `web/src/lib/http.ts`:**
     - Tambahkan `"RATE_LIMITED"` ke union `ErrorCode` (baris 4–14).
     - Tambahkan helper `rateLimitHeaders(result: RateLimitResult): Record<string, string>` untuk menyertakan `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, dan `X-RateLimit-Reset`.
  3. **Pasang di 3 Route Handler Kritis:**
     - `web/src/app/api/auth/login/route.ts`: cek rate limit **10 request / 15 menit** per kombinasi `login:${ip}:${email}` (atau per IP sebelum parse jika perlu, plus per IP+email setelah parse). Jika ditolak, kembalikan `429` dengan kode `"RATE_LIMITED"` + header rate limit.
     - `web/src/app/api/auth/register/route.ts`: cek rate limit **5 request / 15 menit** per `register:${ip}`.
     - `web/src/app/api/mcp/route.ts`: cek rate limit **120 request / 1 menit** per `mcp:pat:${hashPat(rawPat)}` (atau `mcp:ip:${ip}` bila header `Authorization` tidak ada / tidak valid).
- **Verifikasi & Tes:**
  - Buat `web/tests/security/rate-limit.test.ts`:
    - Verifikasi request ke-1 s/d batas limit lolos (`allowed: true`), request berikutnya ditolak (`allowed: false`, `retryAfterSeconds > 0`), dan reset setelah window berlalu (`vi.useFakeTimers()`).
    - Verifikasi `POST /api/auth/login` mengembalikan `429` setelah melampaui batas.

---

#### Task 1.3: HTTP Security Headers, CSP & Standalone Build di `next.config.ts` (`P0`)
- **Masalah Saat Ini:**
  `web/next.config.ts` saat ini hanya berisi `{ reactStrictMode: true }` tanpa security headers, CSP, maupun konfigurasi `output: "standalone"` untuk Docker production.
- **Perubahan Eksak:**
  1. Edit `web/next.config.ts`:
     - Set `poweredByHeader: false`
     - Set `output: "standalone"`
     - Tambahkan `async headers()` untuk `source: "/(.*)"` dengan header berikut:
       - `X-Content-Type-Options`: `nosniff`
       - `X-Frame-Options`: `DENY`
       - `Referrer-Policy`: `strict-origin-when-cross-origin`
       - `Permissions-Policy`: `camera=(), microphone=(), geolocation=()`
       - `Strict-Transport-Security`: `max-age=31536000; includeSubDomains` (**hanya** ditambahkan jika `process.env.NODE_ENV === "production"` agar tidak mengganggu akses `http://localhost` saat dev/test lokal)
       - `Content-Security-Policy`:
         `default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'`
         *(Catatan: `'unsafe-inline'` dipakai sementara agar kompatibel dengan Next.js App Router hydration & inline style preview tanpa memerlukan custom nonce middleware; peningkatan ke CSP nonce dapat dilakukan di fase lanjutan bila diperlukan).*
- **Verifikasi & Tes:**
  - Buat `web/tests/security/headers.test.ts` yang mengimpor `nextConfig`, memanggil `nextConfig.headers()`, dan memverifikasi seluruh header wajib tersedia serta `output === "standalone"` dan `poweredByHeader === false`.
  - Jalankan `npm run build` di `web/` untuk memastikan build standalone sukses.

---

#### Task 1.4: Perkuat Sanitasi HTML & CSS UI Studio (Defense-in-Depth) (`P1`)
- **Masalah Saat Ini:**
  `web/src/lib/sanitize-html.ts` (baris 5–19) sudah menghapus `<script>`, `on*`, dan `javascript:`, namun masih bisa ditembus oleh tag berisiko seperti `<iframe srcdoc=...>`, `<object>`, `<embed>`, `<applet>`, `<base>`, `<meta http-equiv="refresh">`, `xlink:href`, `vbscript:`, `data:text/html`, serta `@import url(...)` eksternal pada CSS. Meski `<iframe sandbox="">` di `UiStudioTab.tsx` menjadi batas isolasi utama, sanitasi server-side tetap harus ketat.
- **Perubahan Eksak:**
  1. Edit `web/src/lib/sanitize-html.ts`:
     - Di `sanitizeHtmlContent`:
       - Hapus tag & konten untuk `<script>`, `<iframe`, `<object`, `<embed`, `<applet`, `<base`, `<meta`, `<link` (baik berpasangan maupun self-closing).
       - Hapus atribut `on[a-z]+`, `srcdoc`, dan `formaction` berbahaya.
       - Netralkan skema `javascript:`, `vbscript:`, dan `data:text/html` (termasuk variasi whitespace/case-insensitive dan `xlink:href`).
     - Di `sanitizeCssContent`:
       - Hapus `javascript:`, `vbscript:`, `expression(...)`, `-moz-binding`, dan blokir semua `@import` eksternal (`@import ...;`).
- **Verifikasi & Tes:**
  - Perluas `web/tests/ui-studio/ui-studio-pins.test.ts` dengan payload bypass XSS: `<svg onload=alert(1)>`, `<iframe srcdoc="<script>alert(1)</script>">`, `<meta http-equiv="refresh" content="0;url=javascript:alert(1)">`, `JaVaScRiPt:alert(1)`, `data:text/html,<script>alert(1)</script>`, dan CSS `@import url("https://evil.test/x.css");`.

---

### FASE 2 — API Reliability, Error Handling & DB Atomicity (`P0` / `P1`)

#### Task 2.1: Penanganan Malformed JSON & Prisma Error Codes di `http.ts` (`P0`)
- **Masalah Saat Ini:**
  Di `web/src/lib/http.ts` (baris 60–75), `handleRouteError` hanya menangani `AppError` dan `ZodError`. Jika client mengirim JSON rusak (`request.json()` melempar `SyntaxError`) atau memicu constraint Prisma (`P2002` unique, `P2003` foreign key, `P2025` record not found), server mengembalikan `500 INTERNAL_ERROR` alih-alih `400`/`404`/`409`.
- **Perubahan Eksak:**
  1. Tambahkan `"SERVICE_UNAVAILABLE"` ke union `ErrorCode` di `web/src/lib/http.ts`.
  2. Di `handleRouteError(err: unknown)`:
     - Jika `err instanceof SyntaxError`: return `fail("Payload JSON tidak valid.", "BAD_REQUEST", 400)`.
     - Jika `err instanceof Prisma.PrismaClientKnownRequestError`:
       - `err.code === "P2002"` → `fail("Data sudah terdaftar (konflik keunikan).", "CONFLICT", 409)`
       - `err.code === "P2003"` → `fail("Referensi relasi data tidak valid.", "BAD_REQUEST", 400)`
       - `err.code === "P2025"` → `fail("Data yang diminta tidak ditemukan.", "NOT_FOUND", 404)`
     - Jika `err instanceof Prisma.PrismaClientValidationError`:
       - return `fail("Parameter query tidak valid.", "VALIDATION_ERROR", 400)`.
- **Verifikasi & Tes:**
  - Perluas `web/tests/foundation/http-and-db.test.ts` untuk memverifikasi mapping `SyntaxError` (`400`), `P2002` (`409`), `P2003` (`400`), dan `P2025` (`404`).

---

#### Task 2.2: Transaksi Atomik pada `verifyContextReport` & `updateUiAnnotationStatus` (`P1`)
- **Masalah Saat Ini:**
  - `verifyContextReport` (`web/src/lib/services/review-gate.ts`, baris 338–374) menjalankan `prisma.card.update`, `prisma.comment.create`, dan `recordTraceLog` secara terpisah. Jika salah satu gagal di tengah jalan, status kartu dan audit log menjadi tidak sinkron.
  - `updateUiAnnotationStatus` (`web/src/lib/services/ui-studio.ts`, baris 304–359) menjalankan `prisma.uiAnnotation.update`, `prisma.comment.create`, dan `recordTraceLog` secara terpisah.
- **Perubahan Eksak:**
  1. Di `web/src/lib/services/review-gate.ts` (`verifyContextReport`):
     - Bungkus `tx.card.update(...)`, `tx.comment.create(...)` (bila ada komentar), dan `recordTraceLog(..., tx)` ke dalam `await prisma.$transaction(async (tx) => { ... })`.
  2. Di `web/src/lib/services/ui-studio.ts` (`updateUiAnnotationStatus`):
     - Bungkus `tx.uiAnnotation.update(...)`, `tx.comment.create(...)` (bila ada `resolutionNote`), dan `recordTraceLog(..., tx)` ke dalam `await prisma.$transaction(async (tx) => { ... })`.
- **Verifikasi & Tes:**
  - **Penting (Pitfall Mock):** Update mock `mockPrisma.$transaction` di `web/tests/kanban/review-gate.test.ts`, `web/tests/ui-studio/ui-studio-pins.test.ts`, dan `web/tests/e2e/full-workflow.test.ts` agar meneruskan `mockPrisma` ke callback transaksi (`mockPrisma.$transaction.mockImplementation(async (fn) => fn(mockPrisma))`).
  - Verifikasi seluruh test suite lulus 100%.

---

#### Task 2.3: Real Database Health Check di `/api/health` (`P0`)
- **Masalah Saat Ini:**
  `web/src/app/api/health/route.ts` hanya mengembalikan `{ status: "ok" }` statis sehingga Docker/load balancer tidak dapat mendeteksi kegagalan koneksi PostgreSQL.
- **Perubahan Eksak:**
  1. Edit `web/src/app/api/health/route.ts`:
     - Catat `startedAt = Date.now()`.
     - Jalankan `await prisma.$queryRaw\`SELECT 1\``.
     - Jika sukses: kembalikan `ok({ status: "ok", db: "up", latencyMs: Date.now() - startedAt, service: "harnesboard-v2-web", timestamp: new Date().toISOString() })` (HTTP `200`).
     - Jika gagal: log error ke server (`console.error("[HEALTH_CHECK_ERROR]", err)`) dan kembalikan `fail("Database tidak dapat dijangkau.", "SERVICE_UNAVAILABLE", 503)` tanpa membocorkan detail koneksi/kredensial.
- **Verifikasi & Tes:**
  - Tambah unit test di `web/tests/foundation/http-and-db.test.ts` untuk `GET /api/health` saat DB normal (`200`, `db: "up"`) dan saat DB error (`503`, `SERVICE_UNAVAILABLE`).

---

### FASE 3 — Database Migrations, Seed Guard & Dependency Audit (`P0`)

#### Task 3.1: Prisma Migration History & Production Seed Guard (`P0`)
- **Masalah Saat Ini:**
  Folder `web/prisma/` belum memiliki `migrations/`. Deployment production tidak boleh memakai `prisma db push` karena berisiko kehilangan data atau schema drift. Selain itu, `web/prisma/seed.ts` membuat akun demo (`kresna@ikhlascipta.id`, dll.) tanpa penjagaan environment.
- **Perubahan Eksak:**
  1. Nyalakan PostgreSQL lokal via `docker compose up -d` di `web/`, pastikan `.env` terisi benar, lalu jalankan:
     `npx prisma migrate dev --name init`
     untuk menghasilkan `web/prisma/migrations/<timestamp>_init/migration.sql` dan `migration_lock.toml`.
  2. Tambah script di `web/package.json`:
     `"db:migrate:deploy": "prisma migrate deploy"`
  3. Edit `web/prisma/seed.ts` (di awal `main()`):
     - Cek:
       ```ts
       if (process.env.NODE_ENV === "production" && process.env.ALLOW_PROD_SEED !== "true") {
         throw new Error("Seed demo diblokir di production. Set ALLOW_PROD_SEED=true jika benar-benar disengaja.");
       }
       ```
- **Verifikasi & Tes:**
  - Pastikan `npx prisma migrate status` melaporkan database sinkron dengan migrasi `init`.
  - Pastikan menjalankan `seed.ts` dengan `NODE_ENV=production` tanpa `ALLOW_PROD_SEED=true` ditolak.

---

#### Task 3.2: Patch Kerentanan Dependensi (`npm audit`) (`P0`)
- **Masalah Saat Ini:**
  `web/` memiliki 5 vulnerability High di production dependencies (`zod < 4.6.6`, `deepmerge-ts < 8.0.0`, `effect <= 3.22.0` via `@prisma/config`) + 3 devDependencies (`vitest`/`tinypool`). `harness/` memiliki 3 vulnerability di devDependencies (`vitest`/`tinypool`).
- **Langkah Aman & Terurut:**
  1. **Di `web/`:**
     - Jalankan `npm audit fix` (tanpa `--force` dulu) untuk memperbarui paket non-breaking.
     - Periksa versi terbaru yang kompatibel untuk `prisma` / `@prisma/client` (6.x terbaru) dan `@modelcontextprotocol/sdk` (apakah sudah mendukung Zod v4 atau masih Zod v3).
     - **Peringatan Kompatibilitas:** JANGAN langsung memaksa upgrade `zod` ke `4.x` jika `@modelcontextprotocol/sdk` di proyek masih membutuhkan Zod v3 (`zod-to-json-schema`), karena `registerCoreMcpTools` di `web/src/lib/mcp/tools.ts` menggunakan skema Zod langsung pada `server.tool(...)`. Upgrade `@modelcontextprotocol/sdk` ke versi terbaru yang mendukung Zod v4 terlebih dahulu jika ingin ke Zod v4, atau dokumentasikan mitigasi bila belum didukung.
  2. **Di `harness/`:**
     - Evaluasi upgrade `vitest` dari v3 ke v4/v5 atau patch lockfile jika tidak ada breaking change pada `tests/harness-cli.test.ts`.
  3. **Verifikasi Ulang:**
     - Jalankan `npm run typecheck`, `npm run lint`, `npm test`, dan `npm run build` di `web/` serta `typecheck` & `test` di `harness/`.
     - Jalankan `npm audit --omit=dev` di `web/` dan catat hasilnya di `docs/HANDOFF.md`.

---

### FASE 4 — Production Deployment, Docker & Frontend Resilience (`P0` / `P1`)

#### Task 4.1: Multi-Stage `Dockerfile`, `.dockerignore` & `docker-compose.prod.yml` (`P0`)
- **Perubahan Eksak:**
  1. **Buat `web/.dockerignore`:** abaikan `node_modules`, `.next`, `.env`, `.env.*` (kecuali `.env.example`), `tests`, `coverage`, `*.tsbuildinfo`.
  2. **Buat `web/Dockerfile` (3-Stage):**
     - `Stage 1 (deps)`: `FROM node:22-alpine AS deps` → copy `package.json`, `package-lock.json`, `prisma/` → `npm ci`.
     - `Stage 2 (builder)`: `FROM node:22-alpine AS builder` → copy `deps`, source `web/` → `npx prisma generate` → `npm run build` (memanfaatkan `output: "standalone"`).
     - `Stage 3 (runner)`: `FROM node:22-alpine AS runner` → `ENV NODE_ENV=production`, buat user non-root `nextjs` (uid 1001), copy `.next/standalone`, `.next/static`, `prisma/migrations` (untuk `migrate deploy`), set `USER nextjs`, `EXPOSE 3000`, `HEALTHCHECK` memanggil `http://127.0.0.1:3000/api/health`, `CMD ["node", "server.js"]`.
  3. **Buat `docker-compose.prod.yml` di root `project/v2/`:**
     - Service `postgres`: `postgres:16-alpine`, tanpa `ports:` publik (hanya internal Docker network), credential dari `${POSTGRES_USER}`, `${POSTGRES_PASSWORD}`, `${POSTGRES_DB}`, `healthcheck` `pg_isready`.
     - Service `web`: build dari `./web/Dockerfile`, `depends_on: postgres (condition: service_healthy)`, env `DATABASE_URL`, `JWT_SECRET`, `NEXT_PUBLIC_APP_URL`, `NODE_ENV=production`, `ports: ["3000:3000"]` (di belakang reverse proxy TLS seperti Nginx/Caddy/Traefik).
  4. **Perbarui `web/.env.example`:** lengkapi contoh konfigurasi production (`NODE_ENV`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL`, `JWT_SECRET`, `NEXT_PUBLIC_APP_URL`).
- **Verifikasi:**
  - Jika Docker Desktop aktif, jalankan `docker build -t harnesboard-v2-web:prod ./web` untuk memastikan image ter-build bersih tanpa error.

---

#### Task 4.2: Error Boundaries & Loading UI di Next.js App Router (`P1`)
- **Masalah Saat Ini:**
  Belum ada `error.tsx`, `global-error.tsx`, `not-found.tsx`, maupun `loading.tsx` di `web/src/app/`. Error runtime pada Server Component atau halaman tidak ditemukan akan menampilkan halaman default Next.js yang kurang rapi.
- **Perubahan Eksak:**
  1. Buat `web/src/app/not-found.tsx` — halaman 404 monokrom dengan tombol kembali ke Dashboard (`/`).
  2. Buat `web/src/app/error.tsx` (`"use client"`) — menangkap error route segmen, menampilkan pesan ramah + tombol "Coba Lagi" (`reset()`) tanpa membocorkan `err.stack` ke UI.
  3. Buat `web/src/app/global-error.tsx` (`"use client"`) — fallback root layout error boundary.
  4. Buat `web/src/app/(dashboard)/boards/[id]/loading.tsx` — skeleton loading hairline sesuai `DESIGN_SYSTEM.md`.
- **Verifikasi:**
  - `npm run typecheck`, `npm run lint`, dan `npm run build` di `web/` lulus 0 error.

---

### FASE 5 — Packaging & Ketahanan CLI Harness v2 (`P1`)

#### Task 5.1: Build Pipeline Distribusi & Error Resilience untuk `harness/` (`P1`)
- **Masalah Saat Ini:**
  1. `harness/package.json` menunjuk `"bin": { "harness": "./src/cli.ts" }` tanpa build JS (`dist/`), sehingga tidak bisa dijalankan via `node` biasa setelah install paket.
  2. `harness/src/api-client.ts` (baris 39) memanggil `await res.json()` tanpa mengecek `Content-Type`; jika reverse proxy produksi membalas HTML `502 Bad Gateway` atau `504 Gateway Timeout`, CLI akan crash dengan `SyntaxError: Unexpected token '<'`.
  3. `fetchImpl` belum memiliki request timeout.
- **Perubahan Eksak:**
  1. **Buat `harness/tsconfig.build.json`:** extend `./tsconfig.json` dengan `noEmit: false`, `outDir: "dist"`, `rootDir: "src"`, `declaration: true`, `include: ["src/**/*.ts"]`.
  2. **Perbarui `harness/package.json`:**
     - `"bin": { "harness": "./dist/cli.js" }`
     - `"files": ["dist", "templates"]`
     - Tambah script `"build": "tsc -p tsconfig.build.json"`
  3. **Verifikasi `TEMPLATES_DIR` di `harness/src/commands/init.ts` (baris 7):**
     - `path.resolve(__dirname, "../../templates")` tetap valid baik dari `src/commands/init.ts` maupun `dist/commands/init.js` (keduanya kedalaman 2 dari root `harness/`). Tambahkan cek `if (!fs.existsSync(TEMPLATES_DIR))` dengan pesan error yang jelas.
  4. **Perbarui `harness/src/api-client.ts`:**
     - Tambahkan `signal: AbortSignal.timeout(30_000)` pada `fetchImpl`.
     - Cek `res.headers.get("content-type")` sebelum memanggil `res.json()`. Jika bukan JSON, baca `await res.text()` (potong max 300 karakter) dan lempar error terformat: `API ${res.status} (${res.statusText}): ${snippet}`.
     - Tambahkan warning `console.warn` sekali jika `baseUrl` dimulai dengan `http://` dan bukan `localhost` / `127.0.0.1` (mengingatkan agar memakai HTTPS di production).
- **Verifikasi & Tes:**
  - Tambah test di `harness/tests/harness-cli.test.ts` untuk skenario server mengembalikan HTML `502 Bad Gateway` (memastikan pesan error informatif, bukan `SyntaxError`).
  - Jalankan `npm run typecheck`, `npm run build`, `npm test`, dan `node dist/cli.js --help` di `harness/`.

---

### FASE 6 — Real PostgreSQL Integration Testing, Git/CI & Go-Live Checklist (`P0`)

#### Task 6.1: Integration Test Suite Melawan PostgreSQL 16 Nyata (`P0`)
- **Masalah Saat Ini:**
  Seluruh 50 unit/E2E test di `web/tests/` menggunakan `vi.mock("@/lib/prisma")`. Belum ada automated test yang membuktikan query Prisma, constraint PostgreSQL, transaksi, dan HTTP route handlers berjalan benar di database nyata.
- **Perubahan Eksak:**
  1. **Buat `web/vitest.integration.config.ts`:** hanya menjalankan `tests/integration/**/*.test.ts` dengan `testTimeout: 30_000` dan `poolOptions` sequential agar tidak saling bertabrakan di DB test.
  2. **Tambah script di `web/package.json`:** `"test:integration": "vitest run --config vitest.integration.config.ts"`.
  3. **Buat `web/tests/integration/postgres-e2e.test.ts`:**
     - Gunakan `TEST_DATABASE_URL` (atau fallback `DATABASE_URL` dengan guard agar tidak menghapus data non-test; bersihkan data uji di `beforeAll`/`afterAll`).
     - Skenario wajib melawan PostgreSQL 16 nyata:
       1. Register user + duplicate email → `409 CONFLICT` (constraint `P2002` nyata).
       2. Login + generate PAT (`hb_pat_...`) + revoke PAT → akses MCP langsung `401`.
       3. Create Board (5 kolom otomatis) + akses non-member → `403 FORBIDDEN` + tercatat `TraceLog (MCP_CALL: DENIED)`.
       4. `createUiAnnotation` dengan `cardId` milik board lain → ditolak `404` (verifikasi fix IDOR Task 1.1).
       5. Auto-link UI Pin → kartu otomatis muncul di kolom `To Do`.
       6. Review Gate penuh: `moveCard("Review")` tanpa report (`422`), `submit_context_report`, `moveCard("Done")` via PAT (`422 AI_CANNOT_MARK_DONE`), human verify via `SESSION`, `resolve_ui_pin`, `moveCard("Done")` (`200`), dan verifikasi 4 metrik KPI `getBoardTraceLogsAndMetrics`.
       7. `GET /api/health` → `200` (`db: "up"`).

---

#### Task 6.2: Inisialisasi Git Repository, `.gitignore` Ketat & GitHub Actions CI (`P0`)
- **Masalah Saat Ini:**
  Direktori `project/v2` belum memiliki `.git` dan belum memiliki pipeline CI. Selain itu, terdapat file `.neokanban.json` di root `project/v2` yang berisi token PAT nyata — **sangat berbahaya jika ter-commit ke Git**.
- **Perubahan Eksak:**
  1. **Buat/Perbarui `.gitignore` di root `project/v2/.gitignore`:**
     Pastikan berisi minimal:
     - `node_modules/`
     - `.next/`, `out/`, `build/`, `harness/dist/`
     - `.env`, `.env.*`, `!.env.example`
     - `.neokanban.json`, `.kanban-map.json`
     - `harnesboard.config.json`, `.harnesboard-manifest.json`
     - `*.tsbuildinfo`, `coverage/`
  2. **Inisialisasi Git (`git init`)** di `project/v2` dan verifikasi `git status` agar tidak ada file rahasia (`.env`, `.neokanban.json`) yang masuk staging.
  3. **Buat `.github/workflows/ci.yml`:**
     - Trigger: `push` & `pull_request` pada `main`/`master`.
     - Job `web`: service `postgres:16-alpine`, jalankan `npm ci`, `npx prisma generate`, `npx prisma migrate deploy`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:integration`, `npm run build`.
     - Job `harness`: jalankan `npm ci`, `npm run typecheck`, `npm run build`, `npm test`.

---

#### Task 6.3: Checklist Verifikasi Akhir & Go-Live (`P0`)
Sebelum aplikasi dinyatakan live di server produksi:
- [x] Seluruh test kode & build lokal lulus: `web` (`typecheck`, `lint`, `npm test`, `npm run build`) dan `harness` (`typecheck`, `build`, `npm test`). *(Catatan: `npm run test:integration` siap dijalankan di CI GitHub Actions atau lokal setelah Docker/PostgreSQL port 5433 dinyalakan).*
- [x] `npm audit` untuk `harness/` = **0 vulnerabilities**, dan di `web/` kerentanan `zod`, `vitest`, `tinypool` sudah ditutup (sisa 4 transitive High di `deepmerge-ts` & `effect` di bawah `@prisma/config` CLI Prisma 6).
- [ ] `JWT_SECRET` produksi digenerate acak minimal 32–64 karakter (`openssl rand -hex 32`).
- [ ] `POSTGRES_PASSWORD` produksi unik dan kuat; port PostgreSQL (`5432`) tidak terekspos ke internet publik.
- [ ] Reverse proxy (Nginx / Caddy / Cloudflare Tunnel / Traefik) aktif dengan TLS/HTTPS valid dan meneruskan header `X-Forwarded-For` serta `X-Forwarded-Proto`.
- [ ] `prisma migrate deploy` dijalankan pada database produksi sebelum traffic dibuka (tanpa `db:seed` demo).
- [ ] Jadwal backup PostgreSQL harian (`pg_dump` terkompresi) dikonfigurasi.
- [ ] Smoke test pasca-deploy: `GET https://<domain>/api/health` → `200`, register/login, buat PAT, uji `harness status` & koneksi Remote MCP `/api/mcp` dari IDE.
- [x] Perbarui `docs/HANDOFF.md` dengan catatan kesiapan rilis produksi.

---

## 6. Pitfalls & Catatan Teknis Penting

1. **Kompatibilitas Zod v3 vs `@modelcontextprotocol/sdk@1.12.1`:**
   `@modelcontextprotocol/sdk@1.12.1` di `web/package.json` menggunakan `zod-to-json-schema` yang secara internal mengharapkan Zod v3. Jangan menjalankan `npm audit fix --force` secara membabi buta ke `zod@4.x` tanpa menguji `web/src/lib/mcp/tools.ts` dan `tests/mcp/remote-mcp.test.ts` (atau meng-upgrade `@modelcontextprotocol/sdk` ke versi yang mendukung Zod v4).
2. **Mock `prisma.$transaction` di Unit Test:**
   Saat membungkus `verifyContextReport` dan `updateUiAnnotationStatus` ke dalam `prisma.$transaction(async (tx) => ...)`, pastikan semua file test yang mem-mock `@/lib/prisma` mengimplementasikan `$transaction` untuk memanggil callback dengan `mockPrisma`.
3. **Google Fonts (`Geist` & `Geist Mono`) saat Docker Build:**
   `web/src/app/layout.tsx` menggunakan `next/font/google`. Stage `builder` pada `Dockerfile` membutuhkan akses internet ke `fonts.googleapis.com` saat `npm run build` dijalankan. Jika server build bersifat *air-gapped*, siapkan file font lokal (`next/font/local`).
4. **Konvensi Next.js 16 Dynamic Params & Cookies:**
   Seluruh `params` pada route handler & page di Next.js 16 berbentuk `Promise<{ ... }>` (`await context.params`), dan `cookies()` bersifat async (`await cookies()`).
5. **Lingkungan Shell Lokal (Windows PowerShell 5.1):**
   Untuk eksekusi perintah lokal di Windows, PowerShell 5.1 tidak mendukung operator `&&`. Gunakan `;` dan cek `$LASTEXITCODE`.
6. **Kerahasiaan Token PAT di Workspace:**
   Jangan pernah menghapus aturan ignore untuk `.env` atau `.neokanban.json` di `.gitignore`, dan jangan menyalin token `hb_pat_...` / `neokan_pat_...` ke dalam file dokumentasi atau kode.
