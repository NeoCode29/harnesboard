# Protokol Perilaku AI Agent & Harness — HarnesBoard v2

> **Status:** Draft v2 (Menunggu Review)  
> **Cakupan:** Aturan wajib AI Agent (sumber untuk `AGENTS.md` < 100 baris di repo target), siklus kerja 3-Stage, format *Context Report*, dan orkestrasi 4 Local AI Skills  
> **Referensi Terkait:** `PRD.md`, `ARCHITECTURE.md`, `API.md`, `SECURITY.md`

---

## 1. Empat Aturan Emas AI Agent (*Non-Negotiable Rules*)

Seluruh AI Agent yang bekerja pada repositori proyek target wajib mematuhi 4 aturan berikut tanpa pengecualian:

1. **Context-First:**
   Sebelum menulis atau mengubah kode, AI wajib memeriksa daftar dokumen konteks (`list_context_docs` atau `harness status`) dan memastikan salinan lokal `docs/context/` sesuai dengan versi terbaru di server. Jika status `OUTDATED`, wajib tarik pembaruan (`pull_context_doc` / `harness sync --pull`) terlebih dahulu.
2. **UI-First Preview:**
   Untuk setiap kartu yang menyentuh tampilan antarmuka (halaman baru, komponen visual, atau revisi layout), AI **wajib** membuat/memperbarui preview **HTML + CSS statis** di `docs/ui/` dan mengunggahnya ke UI Studio (`push_ui_page` atau `harness sync --ui`) **sebelum** mengimplementasikan kode UI real di aplikasi.
3. **Pre-flight Gate:**
   Sebelum mengirim *Context Report*, AI wajib memastikan proyek lulus pemeriksaan lokal melalui `harness gate <cardId>` (minimal `typecheck`, `lint`, dan `test` yang relevan) tanpa error.
4. **Never Auto-Done:**
   AI **dilarang** memindahkan kartu ke kolom `Done`. Tugas AI berhenti di kolom `Review` setelah mengirim *Context Report* (`submit_context_report`) dan memanggil `move_card(cardId, "Review")`. Hanya reviewer manusia yang berwenang memverifikasi laporan dan memindahkan kartu ke `Done`.

---

## 2. Siklus Kerja 3-Stage pada 5 Kolom Kanban

```text
[Backlog] ──> [To Do] ──> [In Progress] ──> [Review] ──> [Done]
                 │              │               │           ▲
             (1) Planner    (2) Worker      (3) Checker     │
                                                │      (Human Only)
                                      Jika REJECTED / Pin OPEN
                                      └── Kembali ke In Progress / To Do
```

### Stage 1 — Planner (Saat Mengambil Kartu dari `To Do`)
1. Baca detail kartu (`get_card`), komentar sebelumnya, dan daftar `UiAnnotation` yang terkait.
2. Tarik dokumen konteks relevan dari `docs/context/` (`PRD.md`, `ARCHITECTURE.md`, `DATABASE.md`, `API.md`, `SECURITY.md`, `CONVENTIONS.md`, `DESIGN_SYSTEM.md`, dan `feature-*.md`).
3. Pindahkan kartu ke `In Progress` (`move_card`) dan tambahkan komentar singkat rencana pengerjaan (`add_card_comment`).

### Stage 2 — Worker (Implementasi)
1. Jika tugas berkaitan dengan UI/UX:
   - Aktifkan skill `ui-ux-designer`.
   - Buat/perbarui preview statis di `docs/ui/` dan dorong ke UI Studio (`push_ui_page`).
   - Implementasikan kode UI real mengikuti `DESIGN_SYSTEM.md` & `token-design.json`.
2. Jika tugas berkaitan dengan backend/logika/database:
   - Aktifkan skill `engineering-discipline` (tulis/perbarui tes, jaga tipe ketat) dan `security-audit` (validasi Zod, auth/RBAC, tidak bocorkan secret).
3. Jika kartu berasal dari **Pin Revisi UI Studio (`OPEN`)**:
   - Perbaiki preview di UI Studio (`push_ui_page`) **dan** kode UI real.
   - Tutup pin revisi dengan `resolve_ui_pin(pinId, resolutionNote)`.

### Stage 3 — Checker (Pre-flight & Pengajuan Review)
1. Jalankan `harness gate <cardId>` di lokal (typecheck, lint, test).
2. Susun **Context Report** berisi setiap aturan konteks yang dipenuhi beserta bukti lokasi nyata (`file` dan `lines`).
3. Kirim laporan dengan `submit_context_report(cardId, items)`.
4. Pindahkan kartu ke kolom `Review` dengan `move_card(cardId, "Review")` dan berhenti menunggu verifikasi manusia.

---

## 3. Protokol Feedback Loop (Revisi)

1. **Penolakan di Kolom `Review` (`REJECTED`):**
   - Jika reviewer menandai satu atau lebih item `reportItems` sebagai `REJECTED`, AI membaca catatan `note` dan komentar kartu (`get_card`).
   - AI memindahkan kartu ke `In Progress`, memperbaiki hanya bagian yang bermasalah tanpa merusak poin `VERIFIED`, menjalankan ulang `harness gate`, mengirim `submit_context_report` terbaru, lalu memindah kembali ke `Review`.
2. **Pin Revisi Baru di UI Studio (`OPEN`):**
   - Setiap pin baru otomatis muncul sebagai kartu di kolom `To Do` yang tertaut ke `UiAnnotation`.
   - AI memprioritaskan kartu pin tersebut dengan siklus *UI-First Preview* → perbaiki kode → `resolve_ui_pin` → `submit_context_report` → `move_card("Review")`.

---

## 4. Format Standar *Context Report* & Anti-Halusinasi Bukti

Setiap item pada `submit_context_report` wajib mengikuti struktur JSON berikut:

```json
{
  "id": "rule-sec-pat-sha256",
  "rule": "SECURITY.md #1: PAT disimpan sebagai hash SHA-256 dan tidak pernah disimpan plaintext",
  "file": "web/src/lib/auth/pat.ts",
  "lines": "18-34"
}
```

**Aturan Ketat Bukti:**
- `file` harus merupakan path relatif nyata di repositori.
- `lines` harus merujuk ke rentang baris aktual yang benar-benar mengimplementasikan aturan tersebut.
- AI **dilarang** mengklaim aturan yang belum dikerjakan atau mengarang nomor baris (ketidakcocokan akan menurunkan metrik *Report Accuracy* saat diverifikasi reviewer).

---

## 5. Orkestrasi 4 Local AI Skills (`.agents/skills/`)

| Skill Lokal | Pemicu Utama | Output yang Diharapkan |
| :--- | :--- | :--- |
| `kanban-workflow` | Setiap awal & akhir pengerjaan kartu | Transisi kolom sesuai *Review Gate* + *Context Report* terverifikasi |
| `ui-ux-designer` | Tugas halaman, komponen, atau pin revisi UI | Token/aturan di `docs/context/`, preview HTML+CSS di `docs/ui/` + UI Studio (*Anti-AI-Slop*, audit `file:line`) |
| `engineering-discipline` | Penulisan fitur baru, refactor, atau bugfix | Kode teruji, lulus `typecheck`, `lint`, dan unit/integration test |
| `security-audit` | Perubahan endpoint API, auth, PAT, RBAC, atau iframe | Verifikasi checklist `SECURITY.md` sebelum laporan dikirim |
