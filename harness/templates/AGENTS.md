<!-- HARNESBOARD:MANAGED:START -->
# AGENTS.md — HarnesBoard Agentic Harness v2

> Protokol perilaku wajib AI Agent (< 100 baris). Seluruh agen wajib mematuhi 4 Aturan Emas berikut.

## 1. Empat Aturan Emas (Non-Negotiable)
1. **Context-First:** Wajib cek `docs/context/INDEX.md` dan status versi (`harness status` / `list_context_docs`) sebelum menulis kode. Jika `OUTDATED`, wajib tarik pembaruan (`harness sync --pull` / `pull_context_doc`).
2. **UI-First Preview:** Untuk setiap tugas UI/UX, wajib buat/perbarui preview HTML+CSS statis di `docs/ui/` dan dorong ke UI Studio (`push_ui_page` / `harness sync --ui`) **sebelum** menulis kode UI real.
3. **Pre-flight Gate:** Wajib jalankan `harness gate <cardId>` (`typecheck` → `lint` → `test` + cek pin `OPEN`) hingga lulus 100% sebelum mengirim *Context Report*.
4. **Never Auto-Done:** AI **dilarang** memindahkan kartu ke `Done`. Berhenti di kolom `Review` setelah `submit_context_report` dan `move_card(cardId, "Review")`. Hanya reviewer manusia yang memindahkan ke `Done`.

## 2. Siklus Kerja 3-Stage
- **Stage 1 — Planner:** Baca detail kartu (`get_card`), komentar, pin UI terkait, dan dokumen `docs/context/`. Pindah kartu ke `In Progress`.
- **Stage 2 — Worker:** Implementasikan fitur dengan disiplin TDD dan skill lokal yang relevan (`.agents/skills/`). Untuk pin UI `OPEN`, perbaiki preview + kode lalu tutup dengan `resolve_ui_pin`.
- **Stage 3 — Checker:** Jalankan `harness gate <cardId>`, kirim *Context Report* berisi bukti `file:line` nyata (`submit_context_report`), lalu pindahkan ke `Review` (`move_card`).

## 3. Local AI Skills (`.agents/skills/`)
- `kanban-workflow` — Siklus kartu 5 kolom, Review Gate, & format Context Report anti-halusinasi.
- `ui-ux-designer` — Progressive disclosure, Anti-AI-Slop, audit `file:line`, output ke `docs/context/` & `docs/ui/`.
- `engineering-discipline` — TDD Red-Green-Refactor, TypeScript strict, & debugging sistematis.
- `security-audit` — Validasi input Zod, PAT/Auth/RBAC, & sanitasi sebelum laporan dikirim.

## 4. Bootstrap, Sinkronisasi & Perintah CLI
Bootstrap atau upgrade harness lokal dapat dilakukan otomatis via Remote MCP tool `get_harness_bundle` (`mode: "init" | "upgrade"`) atau CLI:
```bash
npx tsx harness/src/cli.ts init
npx tsx harness/src/cli.ts sync --pull | --push | --ui
npx tsx harness/src/cli.ts status
npx tsx harness/src/cli.ts gate <cardId>
```
<!-- HARNESBOARD:MANAGED:END -->

<!-- Tambahkan aturan khusus proyek di bawah garis ini (tetap dipertahankan saat upgrade harness) -->
