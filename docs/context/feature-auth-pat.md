# Feature Context: Autentikasi Web & Manajemen PAT (`feature-auth-pat`)

> **Scope:** `FEATURE` | **Rute Web:** `/login`, `/register`, `/settings`  
> **Referensi Inti:** `DATABASE.md`, `API.md`, `SECURITY.md`

---

## 1. Tujuan Fitur
Menyediakan autentikasi aman berbasis email/password untuk pengguna Web HarnesBoard serta manajemen *Personal Access Token* (PAT) bergaya *Zero Trust* agar AI Agent (Remote MCP) dan CLI Harness dapat terhubung tanpa akses langsung ke database.

## 2. Model & Endpoint Terkait
- **Model Prisma:** `User`, `PersonalAccessToken`
- **REST API:**
  - `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
  - `GET /api/tokens`, `POST /api/tokens`, `DELETE /api/tokens/[id]`

## 3. Alur & Aturan Bisnis (Acceptance Criteria)
1. **Registrasi (`/register`):**
   - Validasi Zod: `name` (min 2 karakter), `email` valid & unik (`409` jika sudah terdaftar), `password` (min 8 karakter).
   - Password di-hash dengan `bcryptjs` (salt rounds ≥ 10), lalu cookie `hb_session` langsung diset dan user diarahkan ke `/`.
2. **Login (`/login`):**
   - Memverifikasi email + password; jika gagal kembalikan `401` dengan pesan generik (*"Email atau password salah"*).
   - Cookie `hb_session` memakai `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` (production).
3. **Manajemen PAT (`/settings`):**
   - User dapat membuat PAT dengan nama deskriptif (mis. `"Cursor IDE"`, `"Antigravity MCP"`).
   - Format token: `hb_pat_<64-hex-chars>`. Database hanya menyimpan `tokenHash` (SHA-256) dan `tokenHint` (`hb_pat_xxxx...yyyy`).
   - Token asli ditampilkan **hanya sekali** di modal dengan tombol *Copy*; tidak bisa dilihat lagi setelah modal ditutup.
   - Menghapus PAT langsung membatalkan akses token terkait pada permintaan berikutnya.

## 4. Keamanan & Trace Log
- Field `passwordHash` dan `tokenHash` **tidak pernah** dikirim dalam respons API.
- Setiap penggunaan PAT yang valid memperbarui `PersonalAccessToken.lastUsedAt`.
- Permintaan dengan PAT tidak valid/dicabut mengembalikan `401 Unauthorized`.

## 5. Skenario Uji Wajib
- [ ] Register sukses → set `hb_session`; register email duplikat → `409`.
- [ ] Login sukses → akses `/api/auth/me` (`200`); password salah → `401`.
- [ ] Buat PAT → tampil plaintext sekali, tersimpan sebagai SHA-256 di DB.
- [ ] Hapus PAT → request memakai PAT tersebut langsung ditolak (`401`).
