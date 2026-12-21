# Feature Context: Trace Log & Metrik Evaluasi (`feature-trace-log`)

> **Scope:** `FEATURE` | **Rute Web:** `/boards/[id]` (Tab 4 — Trace Log)  
> **Referensi Inti:** `PRD.md`, `DATABASE.md`, `API.md`, `Rancangan_Pengujian_HarnesBoard.md`

---

## 1. Tujuan Fitur
Merekam seluruh aktivitas AI Agent dan manusia secara otomatis untuk transparansi audit kolaborasi serta menyediakan data kuantitatif siap ukur untuk evaluasi empiris Tugas Akhir (*A/B Testing*: Skor Kepatuhan Konteks, Jumlah Revisi, Ketepatan Laporan, dan Kepatuhan PAT).

## 2. Model & Endpoint Terkait
- **Model Prisma:** `TraceLog`, `Card`, `UiAnnotation`
- **REST API:** `GET /api/boards/[id]/trace-logs` (mendukung query `?category=`, `?status=`, `?cardId=`, `?limit=`)
- **Internal Helper:** `web/src/lib/trace-logger.ts` (dipanggil otomatis oleh service MCP, Living Context, UI Studio, dan Review Gate)

## 3. Alur & Aturan Bisnis (Acceptance Criteria)
1. **4 Kartu Ringkasan Metrik di Bagian Atas Tab:**
   - **Context Adherence Score (%):** Rata-rata persentase poin `VERIFIED` terhadap total poin aturan wajib pada seluruh kartu yang telah diverifikasi di board tersebut.
   - **Total Revisi:** Total akumulasi `revisionCount` (penolakan `REJECTED` pada review) + total pin revisi UI (`UI_PIN` `OPEN`/`RESOLVED`).
   - **MCP Call (`Success / Denied`):** Jumlah log `MCP_CALL` berstatus `SUCCESS` dibanding `DENIED`.
   - **UI Pins (`Open / Resolved`):** Jumlah `UiAnnotation` aktif berstatus `OPEN` dibanding `RESOLVED`.
2. **Tabel Log Kronologis (Terbaru di Atas):**
   - Kolom wajib: `Waktu`, `Kategori`, `Pelaku` (`AI` / `HUMAN` + `actorName`), `Kartu`, `Status`, `Skor / Jumlah Revisi`, `Detail`.
3. **4 Kategori Log Baku:**
   - `MCP_CALL` → status `SUCCESS` | `DENIED`
   - `CONTEXT_PULL` → status `SUCCESS` | `OUTDATED`
   - `UI_PIN` → status `OPEN` | `RESOLVED`
   - `CONTEXT_REPORT` → status `CLAIMED` | `VERIFIED` | `REJECTED` (menyimpan `score` dan `retryCount`)
4. **Filter Cepat:** Pengguna dapat memfilter tabel berdasarkan `category`, `status`, dan `cardId`.

## 4. Keamanan & Trace Log
- `TraceLog` bersifat **append-only** (tidak ada endpoint `PATCH` atau `DELETE` untuk memodifikasi histori log).
- Hanya anggota board yang dapat membaca `GET /api/boards/[id]/trace-logs` (`403` untuk non-member).

## 5. Skenario Uji Wajib
- [ ] Pemanggilan tool MCP (berhasil & ditolak `403`) otomatis muncul di tabel dengan kategori `MCP_CALL`.
- [ ] Penarikan dokumen versi lama memunculkan log `CONTEXT_PULL` berstatus `OUTDATED`.
- [ ] Pembuatan & penyelesaian pin UI memunculkan log `UI_PIN` `OPEN` dan `RESOLVED`.
- [ ] Verifikasi laporan memunculkan `CONTEXT_REPORT` dengan perhitungan `score` akurat dan memperbarui 4 kartu metrik.
