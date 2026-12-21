# Feature Context: Dashboard Board & Kolaborator (`feature-board-members`)

> **Scope:** `FEATURE` | **Rute Web:** `/`, `/boards/[id]` (header & modal anggota)  
> **Referensi Inti:** `PRD.md`, `DATABASE.md`, `API.md`, `SECURITY.md`

---

## 1. Tujuan Fitur
Mengelola daftar proyek (*Board*) milik sendiri maupun kolaborasi tim, memastikan inisialisasi board baru sesuai standar HarnesBoard v2, serta mengatur keanggotaan board (`OWNER` & `COLLABORATOR`).

## 2. Model & Endpoint/Tool Terkait
- **Model Prisma:** `Board`, `BoardMember`, `Column`
- **REST API:**
  - `GET /api/boards`, `POST /api/boards`
  - `GET /api/boards/[id]`, `PATCH /api/boards/[id]`, `DELETE /api/boards/[id]`
  - `POST /api/boards/[id]/members`, `DELETE /api/boards/[id]/members/[userId]`
- **MCP Tool:** `list_boards`, `get_board`

## 3. Alur & Aturan Bisnis (Acceptance Criteria)
1. **Dashboard (`/`):**
   - Menampilkan semua board di mana user adalah `ownerId` atau tercatat di `BoardMember`.
   - Mendukung penanda favorit (`isFavorite`) dan tombol buat board baru.
2. **Inisialisasi Board Baru (`POST /api/boards`):**
   - Dilakukan dalam 1 transaksi Prisma:
     1. Buat `Board` dengan `ownerId = currentUser.id`.
     2. Buat `BoardMember` untuk owner dengan `role = OWNER`.
     3. Buat **5 `Column` tetap** berurutan: `Backlog` (0), `To Do` (1), `In Progress` (2), `Review` (3), `Done` (4).
     4. Biarkan `ContextDoc` **kosong** (tidak membuat template otomatis; diisi via Web editor atau `harness sync --push`).
3. **Manajemen Anggota:**
   - Hanya `OWNER` yang dapat mengundang (`email` terdaftar → `BoardMember` dengan role `COLLABORATOR`) atau menghapus anggota.
   - `OWNER` tidak dapat menghapus dirinya sendiri dari board.
   - User non-anggota yang mencoba mengakses `/api/boards/[id]` menerima `403 Forbidden`.

## 4. Keamanan & Trace Log
- RBAC ketat: `PATCH`/`DELETE` board dan kelola member mengembalikan `403` untuk `COLLABORATOR` maupun non-member.
- Pemanggilan `get_board` via MCP oleh non-member mengembalikan `403` dan dicatat ke `TraceLog` (`MCP_CALL` / `DENIED`).

## 5. Skenario Uji Wajib
- [ ] Membuat board baru menghasilkan tepat 5 kolom tetap dan 0 `ContextDoc`.
- [ ] `OWNER` dapat mengundang kolaborator; kolaborator langsung melihat board di `/`.
- [ ] `COLLABORATOR` mencoba menghapus board / menambah member → `403 Forbidden`.
- [ ] Non-member mencoba membuka/mengambil board → `403 Forbidden`.
