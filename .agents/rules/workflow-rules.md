# Workflow & Kanban Rules — HarnesBoard v2

> Diselaraskan dengan `docs/context/BEHAVIOR.md` dan `docs/context/CONVENTIONS.md`.

## 1. Context-First & Interactive Clarification
- **Baca Konteks Wajib:** Sebelum merencanakan atau menulis kode, baca `docs/HANDOFF.md`, `docs/context/INDEX.md`, dan dokumen `feature-*.md` terkait.
- **Klarifikasi Interaktif (`ask_question`):** Jika ada ambiguitas di luar spesifikasi `docs/context/`, ajukan pertanyaan terstruktur via `ask_question` sebelum implementasi.
- **Spesifikasi Fitur Wajib:** Setiap modul baru wajib terdaftar di `docs/context/feature-<slug>.md` dan `docs/context/INDEX.md` sebelum dibuatkan rencana implementasi (`docs/plans/`).

## 2. Alur Kerja 3-Stage Agent Crew (Planner → Worker → Checker)
- **Stage 1 — Planner:** Analisis spesifikasi `feature-*.md` + `DATABASE.md` + `API.md`, susun breakdown task terukur, dan publikasikan ke papan NeoKanban **"HarnesBoard v2"**.
- **Stage 2 — Worker:** Implementasikan kode di `web/` atau `harness/` sesuai `CONVENTIONS.md` dengan disiplin TDD (Red-Green-Refactor). Untuk tugas UI, pastikan preview `docs/ui/` sudah sinkron dengan UI Studio.
- **Stage 3 — Checker:** Jalankan pre-flight check (`typecheck`, `lint`, `test`) dan audit `SECURITY.md` secara independen sebelum memindah kartu ke `Review`.

## 3. Siklus Kartu NeoKanban & Safe Review Gate
- **Transisi Kolom:**
  1. `To Do`: Kartu siap dikerjakan.
  2. `In Progress`: Mulai dikerjakan (`npx tsx scripts/kanban.ts start <cardId>`).
  3. `Review`: Setelah seluruh checklist, pre-flight test, dan bukti kode (`file:line`) lengkap (`npx tsx scripts/kanban.ts review <cardId> --report "..."`).
  4. `Done`: **HANYA boleh dipindahkan oleh human reviewer (Kresna)**. Agen dilarang keras melakukan auto-done.

## 4. Living Handoff Protocol
- Baca `docs/HANDOFF.md` di awal sesi dan perbarui secara ringkas di akhir milestone (`npx tsx scripts/kanban.ts handoff ...`). Jangan membuat file log harian terpisah.
