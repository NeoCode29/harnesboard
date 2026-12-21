# Code Quality & Engineering Discipline Rules — HarnesBoard v2

> Diselaraskan dengan `docs/context/CONVENTIONS.md` dan `docs/context/SECURITY.md`.

## 1. TypeScript Strict & Zod Single Source of Truth
- Wajib `"strict": true` dan `"noUncheckedIndexedAccess": true` di `tsconfig.json`.
- Dilarang menggunakan `any` (implisit maupun eksplisit); gunakan `unknown` + validasi **Zod** di `web/src/lib/validators/`.
- Koneksi database wajib memakai Prisma singleton (`web/src/lib/prisma.ts`).

## 2. Arsitektur Bersih & Shared Business Logic
- Route Handler (`web/src/app/api/**/route.ts`) hanya menangani auth, validasi Zod, pemanggilan service di `web/src/lib/`, dan pemetaan respons (`ok`/`fail`).
- Aturan inti (*Review Gate*, auto-link `UiAnnotation` → `Card` di `To Do`, auto-versioning `ContextDoc`, pencatatan `TraceLog`) wajib berada di `web/src/lib/` agar dipakai bersama oleh REST API dan Remote MCP (`/api/mcp`).
- **YAGNI & Scope Discipline:** Ikuti batasan v2 (`PRD.md` §6) — 11 model DB saja, tanpa tabel Skill/SkillFile di DB Web, tanpa Vercel AI SDK.

## 3. Disiplin TDD & Pre-Flight Gate
- Terapkan siklus **RED-GREEN-REFACTOR** untuk logika inti: *Review Gate*, autentikasi PAT (`401`/`403`/`200`), *upsert* `ContextDoc` + increment `version`, auto-link pin UI → `To Do`, dan kalkulasi *Context Adherence Score*.
- Sebelum memindah kartu ke `Review`, wajib lulus: `npm run typecheck`, `npm run lint`, dan `npm test`.

## 4. Keamanan & Git
- Dilarang hardcode secret, JWT secret, atau PAT plaintext di kode sumber. PAT disimpan sebagai hash SHA-256 (`hb_pat_...`).
- Gunakan Conventional Commits (`feat(web): ...`, `feat(mcp): ...`, `feat(harness): ...`, `fix(...): ...`, `test(...): ...`).
