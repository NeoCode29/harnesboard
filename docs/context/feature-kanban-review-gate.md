# Feature Context: Kanban & Review Gate (`feature-kanban-review-gate`)

> **Scope:** `FEATURE` | **Rute Web:** `/boards/[id]` (Tab 1 — Kanban)  
> **Referensi Inti:** `PRD.md`, `DATABASE.md`, `API.md`, `BEHAVIOR.md`, `SECURITY.md`

---

## 1. Tujuan Fitur
Menyediakan papan Kanban 5 kolom tetap yang dilengkapi mekanisme **Review Gate** berbasis *Context Report* dan checklist verifikasi reviewer agar tidak ada tugas AI yang lolos ke `Done` tanpa bukti kode terverifikasi dan tanpa menyelesaikan seluruh pin revisi UI.

## 2. Model & Endpoint/Tool Terkait
- **Model Prisma:** `Column`, `Card`, `Comment`, `UiAnnotation`, `TraceLog`
- **REST API:**
  - `POST /api/boards/[id]/cards`, `GET /api/cards/[cardId]`, `PATCH /api/cards/[cardId]`, `DELETE /api/cards/[cardId]`
  - `POST /api/cards/[cardId]/move`
  - `POST /api/cards/[cardId]/report`, `PATCH /api/cards/[cardId]/report/verify`
  - `POST /api/cards/[cardId]/comments`
- **MCP Tool:** `get_card`, `create_card`, `move_card`, `submit_context_report`, `add_card_comment`

## 3. Alur & Aturan Bisnis (Acceptance Criteria)
1. **5 Kolom Tetap:** `Backlog`, `To Do`, `In Progress`, `Review`, `Done` (tidak bisa ditambah/dihapus/diubah namanya). Mendukung drag-and-drop via `@dnd-kit` di Web UI.
2. **Aturan Review Gate (Ditegakkan di Backend):**
   - **Pindah ke `Review`:** Ditolak (`422 REVIEW_GATE_BLOCKED`) jika `reportStatus` adalah `NONE` atau `REJECTED`. AI wajib mengirim `submit_context_report` dulu sebelum `move_card(..., "Review")`.
   - **Pindah ke `Done`:**
     - Ditolak (`422 AI_CANNOT_MARK_DONE`) jika dipanggil lewat MCP AI (*Never Auto-Done*).
     - Ditolak (`422 REVIEW_GATE_BLOCKED`) jika `reportStatus !== 'VERIFIED'`.
     - Ditolak (`422 OPEN_UI_PINS_REMAINING`) jika kartu masih memiliki `UiAnnotation` berstatus `OPEN`.
3. **Pengiriman Context Report (`CLAIMED`):**
   - AI mengirim array `items: [{ id, rule, file, lines }]`. Setiap item diset `status: "CLAIMED"`, `card.reportStatus = "CLAIMED"`.
   - Mencatat `TraceLog` (`CONTEXT_REPORT` / `CLAIMED`).
4. **Verifikasi Reviewer di Kolom `Review` (Khusus Manusia via Web Session):**
   - Kartu menampilkan checklist per item (`rule`, `file`, `lines`) dengan tombol `VERIFIED` / `REJECTED` dan input catatan perbaikan (`note` / komentar kartu).
   - Jika seluruh item `VERIFIED` → `card.reportStatus = "VERIFIED"`, hitung `score` (*Context Adherence Score* & *Report Accuracy*), catat `TraceLog` (`CONTEXT_REPORT` / `VERIFIED`).
   - Jika minimal 1 item `REJECTED` → `card.reportStatus = "REJECTED"`, naikkan `card.revisionCount += 1`, catat `TraceLog` (`CONTEXT_REPORT` / `REJECTED`, `retryCount: revisionCount`).

## 4. Keamanan & Trace Log
- Endpoint `PATCH /api/cards/[cardId]/report/verify` menolak autentikasi PAT AI dan hanya menerima sesi Web manusia (`hb_session`).
- Semua perpindahan kolom, klaim laporan, dan hasil verifikasi tercatat kronologis di `TraceLog`.

## 5. Skenario Uji Wajib
- [ ] Pindah kartu ke `Review` saat `reportStatus === 'NONE'` → ditolak `422`.
- [ ] AI mengirim `submit_context_report` → `reportStatus = 'CLAIMED'`, lalu `move_card` ke `Review` → berhasil `200`.
- [ ] AI mencoba `move_card` ke `Done` → selalu ditolak `422`.
- [ ] Reviewer menandai 1 item `REJECTED` → `revisionCount` bertambah 1 dan kartu ditolak masuk `Done`.
- [ ] Reviewer menandai semua item `VERIFIED` dan 0 pin `OPEN` → kartu berhasil pindah ke `Done`.
