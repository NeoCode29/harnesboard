# Spesifikasi Keamanan — HarnesBoard v2

> **Status:** Draft v2 (Menunggu Review)  
> **Prinsip Utama:** PAT *Zero Trust*, *Least Privilege*, Isolasi UI Studio, dan *Separation of Duties* pada *Review Gate*  
> **Referensi Terkait:** `ARCHITECTURE.md`, `DATABASE.md`, `API.md`

---

## 1. Model Keamanan PAT (*Zero Trust*)

AI Agent di IDE dan CLI Harness di laptop developer **tidak pernah diberi akses langsung ke PostgreSQL (`DATABASE_URL`)**. Seluruh komunikasi melewati HTTPS ke Web HarnesBoard (`/api/mcp` dan `/api/*`) menggunakan *Personal Access Token* (PAT):

1. **Format Token:** `hb_pat_<32-byte-hex-acak>` (dibangkitkan dengan `crypto.randomBytes(32)`).
2. **Penyimpanan Hash:** Database hanya menyimpan `tokenHash = SHA-256(rawToken)` dan `tokenHint` (misalnya `hb_pat_a1b2...ef90`). Token asli **hanya ditampilkan sekali** saat pembuatan di `/settings`.
3. **Pembaruan Jejak Pakai:** Setiap autentikasi PAT yang berhasil memperbarui `PersonalAccessToken.lastUsedAt`.
4. **Pencabutan Instan:** Menghapus baris `PersonalAccessToken` langsung membatalkan akses token terkait tanpa perlu menunggu masa kedaluwarsa.

---

## 2. Autentikasi Web (Session Cookie)

1. **Hashing Password:** Menggunakan `bcryptjs` dengan *cost factor* minimal `10`. `passwordHash` tidak pernah disertakan dalam respons API mana pun.
2. **JWT Session Cookie (`hb_session`):**
   - Ditandatangani dengan `JWT_SECRET` (wajib dari environment variable, minimal 32 karakter).
   - Atribut cookie wajib: `HttpOnly`, `SameSite=Lax`, `Path=/`, serta `Secure` saat `NODE_ENV === 'production'`.
   - Masa berlaku default `7d` (7 hari).

---

## 3. Otorisasi & Matriks Hak Akses (RBAC)

Setiap permintaan ke resource milik board (`/api/boards/[id]/*`, `/api/cards/[cardId]/*`, `/api/annotations/[pinId]`, dan seluruh tool MCP) wajib melewati pemeriksaan keanggotaan pada tabel `BoardMember` / `Board.ownerId`.

| Aksi / Resource | Tanpa Auth / PAT Salah | User Valid (Non-Member) | `COLLABORATOR` | `OWNER` |
| :--- | :---: | :---: | :---: | :---: |
| Akses Board, Card, Context, UI Studio, Trace Log | `401` | `403` | `200` | `200` |
| Kelola Card, ContextDoc, UiPage, Pin Revisi | `401` | `403` | `200` | `200` |
| Verifikasi *Context Report* di kolom `Review` (Web UI) | `401` | `403` | `200` | `200` |
| Edit/Hapus Board & Tambah/Hapus Member | `401` | `403` | `403` | `200` |
| Kelola PAT (`/api/tokens`) | `401` | Hanya milik sendiri | Hanya milik sendiri | Hanya milik sendiri |

### Skenario Uji Keamanan Wajib (Rancangan Pengujian)
1. **Token Tidak Valid / Dihapus → `401 Unauthorized`** (dicatat di `TraceLog` jika board terkait diketahui atau pada log keamanan server).
2. **Token Valid Milik Non-Anggota Board → `403 Forbidden`** dan dicatat ke `TraceLog` board sebagai `MCP_CALL` dengan status `DENIED`.
3. **Token Valid Milik Anggota Board → `200 OK`** dan dicatat ke `TraceLog` board sebagai `MCP_CALL` dengan status `SUCCESS`.

---

## 4. Separation of Duties pada Review Gate

Untuk mencegah AI memanipulasi status penyelesaian tugasnya sendiri:
1. **AI Tidak Dapat Memverifikasi Laporan:** Endpoint `PATCH /api/cards/[cardId]/report/verify` hanya menerima sesi Web manusia (`hb_session`) dan tidak diekspos sebagai tool MCP.
2. **AI Tidak Dapat Memindah ke `Done` (*Never Auto-Done*):** Tool MCP `move_card` secara eksplisit menolak `targetColumn === 'Done'` dengan status `422` (`AI_CANNOT_MARK_DONE`).
3. **Validasi Gate di Server:** Penolakan perpindahan ke `Review` (tanpa laporan) dan ke `Done` (belum `VERIFIED` atau masih ada pin `OPEN`) ditegakkan di backend API, bukan hanya di UI frontend.

---

## 5. Isolasi UI Studio Sandbox (Mitigasi XSS)

Karena `UiPage` menyimpan HTML + CSS buatan user dan AI:
1. **Isolasi `iframe`:** Preview UI Studio wajib dirender menggunakan `<iframe sandbox="" srcDoc={...} />` (tanpa `allow-scripts` dan tanpa `allow-same-origin`) karena cakupan v2 adalah **HTML + CSS statis**.
2. **Larangan Eksekusi Skrip:** Konten `htmlContent` dibersihkan dari tag `<script>` dan atribut event inline (`onclick`, `onerror`, dll.) sebelum dirender atau disimpan.
3. **Keamanan CSS:** Tidak mengizinkan injeksi `javascript:` URL di dalam `cssContent` maupun atribut `href`/`src`.

---

## 6. Validasi Input, Path Safety & Kerahasiaan

1. **Validasi Skema Ketat:** Seluruh payload REST API dan argumen 13 tool MCP divalidasi dengan **Zod** sebelum menyentuh Prisma.
2. **Anti Path Traversal:**
   - `ContextDoc.fileName` hanya mengizinkan pola datar `^[A-Za-z0-9._-]+\.(md|json)$` (menolak `/`, `\`, `..`).
   - `UiPage.path` hanya mengizinkan karakter aman `^[a-zA-Z0-9/_-]+$` tanpa segmen `..`.
3. **Anti SQL Injection:** Seluruh query menggunakan Prisma ORM terparameterisasi; hindari `$queryRawUnsafe`.
4. **Manajemen Secret:** File `.env` dan `harnesboard.config.json` (jika menyimpan PAT lokal) wajib masuk `.gitignore` dan tidak pernah di-commit ke repositori.
