# Feature Context: Living Context Hub (`feature-living-context`)

> **Scope:** `FEATURE` | **Rute Web:** `/boards/[id]` (Tab 2 — Living Context)  
> **Referensi Inti:** `PRD.md`, `ARCHITECTURE.md`, `DATABASE.md`, `API.md`, `SECURITY.md`

---

## 1. Tujuan Fitur
Menyediakan *Single Source of Truth* untuk seluruh dokumen spesifikasi proyek dalam **1 folder datar** (`docs/context/`) yang berversi otomatis dan dapat disinkronkan dua arah antara Web HarnesBoard, AI Agent (MCP), dan CLI Harness lokal.

## 2. Model & Endpoint/Tool Terkait
- **Model Prisma:** `ContextDoc`, `TraceLog`
- **REST API:**
  - `GET /api/boards/[id]/context`
  - `GET /api/boards/[id]/context/[fileName]`
  - `PUT /api/boards/[id]/context/[fileName]`
  - `DELETE /api/boards/[id]/context/[fileName]`
- **MCP Tool:** `list_context_docs`, `pull_context_doc`, `push_context_doc`

## 3. Alur & Aturan Bisnis (Acceptance Criteria)
1. **Keadaan Awal Kosong:** Saat board baru dibuat, daftar `ContextDoc` kosong. Pengguna dapat membuat dokumen dari Web UI atau mendorong dokumen dari lokal (`harness sync --push`).
2. **Struktur 1 Folder Datar & Scope:**
   - Tidak ada subfolder; `fileName` unik per board (`@@unique([boardId, fileName])`).
   - `scope: CORE` untuk dokumen inti (`INDEX.md`, `PRD.md`, `ARCHITECTURE.md`, `DATABASE.md`, `API.md`, `SECURITY.md`, `BEHAVIOR.md`, `DESIGN_SYSTEM.md`, `token-design.json`, `CONVENTIONS.md`).
   - `scope: FEATURE` untuk dokumen fitur (`feature-*.md`).
3. **Auto-Versioning:**
   - Pembuatan pertama memakai `version = 1`.
   - Setiap `PUT` atau `push_context_doc` yang mengubah konten menaikkan `version` sebesar `+1` secara atomik di server.
4. **Deteksi `OUTDATED`:**
   - Saat klien (AI atau CLI) memanggil `pull_context_doc` / `GET .../[fileName]?localVersion=N`:
     - Jika `localVersion < doc.version`, server mencatat `TraceLog` (`CONTEXT_PULL` / `OUTDATED`) dan mengembalikan konten terbaru beserta `version` baru.
     - Jika `localVersion === doc.version` atau tanpa `localVersion`, server mencatat `TraceLog` (`CONTEXT_PULL` / `SUCCESS`).

## 4. Keamanan & Trace Log
- Validasi ketat `fileName` dengan regex `^[A-Za-z0-9._-]+\.(md|json)$` (menolak `/`, `\`, `..` untuk mencegah *path traversal*).
- Hanya anggota board (`OWNER`/`COLLABORATOR`) yang dapat membaca atau mengubah dokumen.

## 5. Skenario Uji Wajib
- [ ] Upsert `PRD.md` pertama kali → `version = 1`; update konten kedua → `version = 2`.
- [ ] `pull_context_doc` dengan `localVersion = 1` saat server di `version = 2` → tercatat `CONTEXT_PULL` / `OUTDATED` di `TraceLog`.
- [ ] Pengiriman `fileName = "../secret.md"` → ditolak `400 Bad Request`.
