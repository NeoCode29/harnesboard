# End-to-End Test Plan & Test Cases — Fitur 1: Autentikasi Web & Manajemen PAT (`feature-auth-pat`)

> **Modul:** Fitur 1 — Autentikasi Web (`/login`, `/register`) & Manajemen PAT (`/settings`)  
> **Referensi Spesifikasi:** [`feature-auth-pat.md`](../context/feature-auth-pat.md), [`SECURITY.md`](../context/SECURITY.md), [`API.md`](../context/API.md)  
> **Automated Test Suite:** [`web/tests/e2e/auth-pat-e2e.test.ts`](../../web/tests/e2e/auth-pat-e2e.test.ts)  
> **Target Pengujian:** Fungsionalitas *end-to-end*, validasi input (Zod), manajemen sesi (`hb_session` JWT), *Zero Trust PAT* (SHA-256), *Separation of Auth*, dan proteksi IDOR/RBAC (`401`/`403`/`200`).

---

## 1. Ruang Lingkup & Endpoint yang Diuji

| Layer | Rute / Endpoint | Mekanisme Auth | Tujuan Pengujian |
| :--- | :--- | :--- | :--- |
| **Web UI** | `/register`, `/login`, `/settings` | Public / `hb_session` | Alur registrasi, login, logout, pembuatan & pencabutan PAT |
| **REST Auth** | `POST /api/auth/register` | Public | Validasi Zod, `bcryptjs`, cek duplikat (`409`), set cookie `hb_session` |
| **REST Auth** | `POST /api/auth/login` | Public | Verifikasi kredensial, anti-user-enumeration (`401`), set cookie `hb_session` |
| **REST Auth** | `GET /api/auth/me` | `hb_session` atau `Bearer PAT` | Verifikasi identitas sesi Web & PAT, update `lastUsedAt` |
| **REST Auth** | `POST /api/auth/logout` | Public / `hb_session` | Penghapusan cookie `hb_session` (`Max-Age=0`) |
| **REST PAT** | `GET /api/tokens` | **Khusus `hb_session`** | Daftar PAT milik sendiri tanpa membocorkan `rawToken` / `tokenHash` |
| **REST PAT** | `POST /api/tokens` | **Khusus `hb_session`** | Bangkitkan `hb_pat_<64-hex>`, simpan SHA-256, tampilkan plaintext 1x |
| **REST PAT** | `DELETE /api/tokens/[id]` | **Khusus `hb_session`** | Pencabutan instan & proteksi IDOR lintas user (`403`/`404`) |
| **Zero Trust RBAC** | `requireBoardAccess` (MCP/REST) | `Bearer PAT` | Matriks keamanan `401` (invalid/revoked), `403` (non-member + `TraceLog DENIED`), `200` (member) |

---

## 2. Prasyarat Lingkungan & Data Uji

### Prasyarat
1. Database PostgreSQL 16 aktif (`docker compose up -d`) dan skema Prisma sudah tersinkronisasi (`npm run db:push`).
2. Aplikasi Next.js berjalan di `http://localhost:3000` (untuk uji manual/browser) atau Vitest dijalankan dari `project/v2/web` (`npm test`).
3. Environment variable `JWT_SECRET` (minimal 32 karakter) dan `DATABASE_URL` terkonfigurasi di `web/.env`.

### Aktor & Data Uji
| Aktor | Nama | Email | Password | Peran Uji |
| :--- | :--- | :--- | :--- | :--- |
| **User A (Owner)** | `Kresna Yuda` | `kresna.e2e@ikhlascipta.id` | `KuatRahasia123!` | Pendaftaran, pembuatan PAT, pemilik board |
| **User B (Outsider)** | `Andi Outsider` | `andi.e2e@ikhlascipta.id` | `PasswordLain123!` | Uji isolasi PAT (IDOR) & akses board non-member (`403`) |

---

## 3. Daftar Detail Test Case

### Grup A — Registrasi Pengguna (`/register` & `POST /api/auth/register`)

#### `TC-AUTH-01` — Registrasi Berhasil & Normalisasi Email (Positive)
- **Prioritas:** Critical
- **Prasyarat:** Email `kresna.e2e@ikhlascipta.id` belum terdaftar di tabel `User`.
- **Langkah Pengujian:**
  1. Buka `/register` atau kirim `POST /api/auth/register` dengan payload:
     ```json
     {
       "name": "  Kresna Yuda  ",
       "email": "  KRESNA.E2E@IkhlasCipta.ID ",
       "password": "KuatRahasia123!"
     }
     ```
  2. Periksa HTTP status, header `Set-Cookie`, respons JSON, dan baris di tabel `User`.
- **Expected Result:**
  - HTTP `201 Created`.
  - `data.user.name` tersimpan rapi ter-trim (`"Kresna Yuda"`), `data.user.email` ter-lowercase (`"kresna.e2e@ikhlascipta.id"`).
  - Field `passwordHash` **tidak ada** pada respons JSON.
  - Header `Set-Cookie` menyetel `hb_session` dengan atribut `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=604800` (7 hari).
  - Di database, `User.passwordHash` terenkripsi dengan prefix `bcryptjs` (`$2a$10$` atau `$2b$10$`) dan tidak sama dengan plaintext.
  - Di Web UI, pengguna otomatis diarahkan ke `/`.

#### `TC-AUTH-02` — Registrasi Ditolak untuk Email Duplikat / Case-Insensitive (Negative)
- **Prioritas:** High
- **Prasyarat:** `TC-AUTH-01` sudah berhasil (`kresna.e2e@ikhlascipta.id` terdaftar).
- **Langkah Pengujian:**
  1. Kirim `POST /api/auth/register` dengan `email: "Kresna.E2E@ikhlascipta.id"` (variasi huruf besar/kecil).
- **Expected Result:**
  - HTTP `409 Conflict`.
  - Body: `{ "error": "Email sudah terdaftar.", "code": "CONFLICT", "details": [] }`.
  - Tidak ada cookie `hb_session` baru yang disetel dan tidak ada duplikasi baris di tabel `User`.

#### `TC-AUTH-03` — Validasi Input Registrasi via Zod (Boundary & Negative)
- **Prioritas:** High
- **Prasyarat:** Tidak ada.
- **Langkah Pengujian:**
  1. Kirim payload dengan `name: "A"` (< 2 karakter), `email: "bukan-email"`, dan `password: "1234567"` (< 8 karakter).
  2. Kirim payload dengan `name` 81 karakter dan `password` 129 karakter.
- **Expected Result:**
  - HTTP `400 Bad Request`.
  - Body memiliki `code: "VALIDATION_ERROR"` dengan array `details` berisi `path` (`name`, `email`, `password`) dan pesan validasi berbahasa Indonesia yang jelas.

---

### Grup B — Login, Session & Logout (`/login`, `/api/auth/*`)

#### `TC-AUTH-04` — Login Berhasil & Verifikasi Sesi di `/api/auth/me` (Positive)
- **Prioritas:** Critical
- **Prasyarat:** User A terdaftar.
- **Langkah Pengujian:**
  1. Buka `/login` atau kirim `POST /api/auth/login` dengan `{ "email": "KRESNA.E2E@ikhlascipta.id", "password": "KuatRahasia123!" }`.
  2. Ambil cookie `hb_session` dari header `Set-Cookie`.
  3. Kirim `GET /api/auth/me` dengan menyertakan cookie `hb_session` tersebut.
- **Expected Result:**
  - Login mengembalikan HTTP `200 OK`, tanpa `passwordHash`, dan menyetel `hb_session`.
  - `GET /api/auth/me` mengembalikan HTTP `200 OK` dengan `data.authMethod === "SESSION"` dan profil `data.user` yang cocok dengan User A.

#### `TC-AUTH-05` — Login Gagal (Password Salah & Email Tidak Terdaftar) — Anti User Enumeration (Security)
- **Prioritas:** Critical
- **Prasyarat:** User A terdaftar; `tidakada@ikhlascipta.id` tidak terdaftar.
- **Langkah Pengujian:**
  1. Kirim `POST /api/auth/login` dengan email User A + password salah (`"SalahBanget123"`).
  2. Kirim `POST /api/auth/login` dengan email `tidakada@ikhlascipta.id` + password sembarang.
- **Expected Result:**
  - Kedua request mengembalikan HTTP `401 Unauthorized` dengan pesan error **identik dan generik**: `"Email atau password salah."` (`code: "UNAUTHORIZED"`).
  - Tidak ada cookie `hb_session` yang disetel.

#### `TC-AUTH-06` — Akses `/api/auth/me` Tanpa Auth atau Cookie JWT Dimodifikasi (Security)
- **Prioritas:** High
- **Prasyarat:** Tidak ada.
- **Langkah Pengujian:**
  1. Kirim `GET /api/auth/me` tanpa header `Authorization` dan tanpa cookie.
  2. Kirim `GET /api/auth/me` dengan cookie `hb_session=eyJhbGciOiJIUzI1NiJ9.tampered.signature`.
- **Expected Result:**
  - Keduanya mengembalikan HTTP `401 Unauthorized` (`code: "UNAUTHORIZED"`).

#### `TC-AUTH-07` — Logout Menghapus Cookie Sesi Secara Penuh (Positive)
- **Prioritas:** High
- **Prasyarat:** User A memiliki cookie `hb_session` aktif.
- **Langkah Pengujian:**
  1. Klik tombol Logout di header atau kirim `POST /api/auth/logout`.
  2. Periksa header `Set-Cookie`.
  3. Kirim `GET /api/auth/me` tanpa token (mengikuti state browser setelah cookie terhapus).
- **Expected Result:**
  - `POST /api/auth/logout` mengembalikan HTTP `200 OK` dengan `data.loggedOut === true`.
  - Header `Set-Cookie` mengosongkan `hb_session=` dengan `Max-Age=0`, `HttpOnly`, `SameSite=Lax`, `Path=/`.
  - Permintaan berikutnya ke `/api/auth/me` ditolak dengan `401 Unauthorized`.

---

### Grup C — Manajemen Personal Access Token (`/settings` & `/api/tokens`)

#### `TC-PAT-01` — Pembuatan PAT Baru, Format Token & Penyimpanan Hash SHA-256 (Critical)
- **Prioritas:** Critical
- **Prasyarat:** User A login dengan `hb_session`.
- **Langkah Pengujian:**
  1. Buka `/settings`, isi nama token `"Antigravity MCP"`, klik **Buat Token** (atau kirim `POST /api/tokens` dengan cookie `hb_session`).
  2. Periksa respons API dan baris baru pada tabel `PersonalAccessToken`.
- **Expected Result:**
  - HTTP `201 Created`.
  - `data.rawToken` sesuai pola regex `^hb_pat_[a-f0-9]{64}$` (total 71 karakter).
  - `data.token.tokenHint` berformat `hb_pat_<4-char>...<4-char-akhir>`.
  - `data.token` **tidak mengandung** field `tokenHash`.
  - Di database, `PersonalAccessToken.tokenHash === SHA256(rawToken)` (64 karakter hex) dan nilai `rawToken` **tidak tersimpan** di database.
  - Di UI `/settings`, modal menampilkan `rawToken` sekali disertai tombol *Copy*.

#### `TC-PAT-02` — Validasi Nama PAT via Zod (Negative)
- **Prioritas:** Medium
- **Prasyarat:** User A login dengan `hb_session`.
- **Langkah Pengujian:**
  1. Kirim `POST /api/tokens` dengan `{ "name": "A" }` (< 2 karakter) dan `{ "name": "   " }` (spasi saja).
- **Expected Result:**
  - HTTP `400 Bad Request` dengan `code: "VALIDATION_ERROR"`.

#### `TC-PAT-03` — Daftar PAT (`GET /api/tokens`) Tidak Pernah Menampilkan Plaintext atau Hash (Security)
- **Prioritas:** Critical
- **Prasyarat:** User A telah membuat minimal 1 PAT (`TC-PAT-01`).
- **Langkah Pengujian:**
  1. Kirim `GET /api/tokens` dengan cookie `hb_session` User A.
- **Expected Result:**
  - HTTP `200 OK`.
  - Setiap item di `data.tokens` hanya berisi `id`, `name`, `tokenHint`, `lastUsedAt`, `createdAt`.
  - Field `rawToken` dan `tokenHash` **tidak ada** di respons (token asli tidak bisa dilihat lagi setelah modal ditutup).
  - Hanya token milik User A yang dikembalikan (token milik User B tidak muncul).

#### `TC-PAT-04` — Autentikasi API Memakai Bearer PAT & Pembaruan `lastUsedAt` (Positive)
- **Prioritas:** Critical
- **Prasyarat:** User A memiliki `rawToken` aktif dari `TC-PAT-01` dengan `lastUsedAt === null`.
- **Langkah Pengujian:**
  1. Kirim `GET /api/auth/me` dengan header `Authorization: Bearer <rawToken>` (tanpa cookie `hb_session`).
  2. Cek `GET /api/tokens` (memakai sesi Web User A) untuk memverifikasi kolom `lastUsedAt`.
- **Expected Result:**
  - `GET /api/auth/me` mengembalikan HTTP `200 OK` dengan `data.authMethod === "PAT"` dan `data.user.id === User A`.
  - `PersonalAccessToken.lastUsedAt` di database & respons `GET /api/tokens` terisi timestamp non-null.

#### `TC-PAT-05` — Separation of Auth: PAT Ditolak Mengakses Endpoint Manajemen Token (Security)
- **Prioritas:** Critical
- **Prasyarat:** User A memiliki `rawToken` aktif.
- **Langkah Pengujian:**
  1. Kirim `GET /api/tokens` dengan `Authorization: Bearer <rawToken>`.
  2. Kirim `POST /api/tokens` (`{ "name": "Escalated PAT" }`) dengan `Authorization: Bearer <rawToken>`.
  3. Kirim `DELETE /api/tokens/<patId>` dengan `Authorization: Bearer <rawToken>`.
- **Expected Result:**
  - Ketiga permintaan ditolak dengan HTTP `403 Forbidden` (`code: "FORBIDDEN"`, pesan: `"Endpoint ini hanya dapat diakses melalui sesi Web manusia."`).
  - AI Agent / pemegang PAT tidak dapat menggandakan atau menghapus PAT lain.

#### `TC-PAT-06` — Proteksi IDOR: User B Tidak Dapat Mencabut PAT Milik User A (Security)
- **Prioritas:** Critical
- **Prasyarat:** User A memiliki PAT `pat_A`; User B login dengan `hb_session` sendiri.
- **Langkah Pengujian:**
  1. Kirim `DELETE /api/tokens/<pat_A>` menggunakan cookie `hb_session` milik User B.
- **Expected Result:**
  - HTTP `403 Forbidden` (`code: "FORBIDDEN"`).
  - PAT `pat_A` tetap aktif di database dan masih bisa digunakan User A.

#### `TC-PAT-07` — Pencabutan PAT Tidak Ditemukan (`404`) (Negative)
- **Prioritas:** Medium
- **Prasyarat:** User A login dengan `hb_session`.
- **Langkah Pengujian:**
  1. Kirim `DELETE /api/tokens/pat_tidak_ada_999` dengan cookie `hb_session` User A.
- **Expected Result:**
  - HTTP `404 Not Found` (`code: "NOT_FOUND"`).

#### `TC-PAT-08` — Pencabutan PAT Instan & Penolakan Seketika (`401`) (Critical)
- **Prioritas:** Critical
- **Prasyarat:** User A memiliki PAT `pat_A` aktif (`rawToken`).
- **Langkah Pengujian:**
  1. Kirim `DELETE /api/tokens/<pat_A>` menggunakan cookie `hb_session` User A.
  2. Segera kirim `GET /api/auth/me` menggunakan `Authorization: Bearer <rawToken>`.
- **Expected Result:**
  - `DELETE` mengembalikan HTTP `200 OK` dengan `{ "revoked": true, "id": "<pat_A>" }`.
  - Permintaan `GET /api/auth/me` berikutnya langsung ditolak dengan HTTP `401 Unauthorized` (`"Personal Access Token tidak ditemukan atau telah dicabut."`).

#### `TC-PAT-09` — Penolakan Format Bearer Header Tidak Valid (Security)
- **Prioritas:** Medium
- **Prasyarat:** Tidak ada.
- **Langkah Pengujian:**
  1. Kirim `GET /api/auth/me` dengan `Authorization: Bearer invalid_prefix_12345`.
  2. Kirim `GET /api/auth/me` dengan `Authorization: Basic dXNlcjpwYXNz`.
- **Expected Result:**
  - Keduanya ditolak dengan HTTP `401 Unauthorized` (`code: "UNAUTHORIZED"`).

---

### Grup D — Zero Trust RBAC Matrix dengan PAT (`401` / `403` / `200`)

#### `TC-SEC-01` — Matriks Akses Board Memakai PAT: Invalid (`401`) vs Non-Member (`403` + TraceLog) vs Member (`200`) (Security)
- **Prioritas:** Critical
- **Prasyarat:** Board `board_1` dimiliki User A (`OWNER`). User B bukan anggota `board_1` dan memiliki PAT aktif `pat_B`.
- **Langkah Pengujian:**
  1. Akses resource board memakai PAT palsu/dicabut → cek status.
  2. Akses `board_1` memakai `pat_B` milik User B (non-member) dengan `logDeniedAsMcp: true` → cek status & `TraceLog`.
  3. Akses `board_1` memakai `pat_A` milik User A (member/owner) → cek status & role.
- **Expected Result:**
  - Langkah 1: HTTP `401 Unauthorized`.
  - Langkah 2: HTTP `403 Forbidden` **dan** tercipta entri `TraceLog` pada `board_1` dengan `category: "MCP_CALL"`, `status: "DENIED"`, `actorType: "AI"`.
  - Langkah 3: HTTP `200 OK` dengan akses `role: "OWNER"`.

---

### Grup E — Full End-to-End Lifecycle (`TC-E2E-01`)

#### `TC-E2E-01` — Siklus Hidup Lengkap Auth Web + PAT Zero Trust Multi-User (E2E)
- **Prioritas:** Critical
- **Alur Bersambung (10 Tahap):**
  1. **Register User A** (`POST /api/auth/register`) → `201` + cookie `hb_session_A`.
  2. **Cek Sesi Web** (`GET /api/auth/me` + `hb_session_A`) → `200` (`authMethod: "SESSION"`).
  3. **Buat PAT** (`POST /api/tokens` + `hb_session_A`) → `201` + `rawToken` (format `hb_pat_<64-hex>`), DB menyimpan SHA-256.
  4. **Pakai PAT untuk Auth** (`GET /api/auth/me` + `Bearer rawToken`) → `200` (`authMethod: "PAT"`), `lastUsedAt` terisi.
  5. **Cek Daftar PAT** (`GET /api/tokens` + `hb_session_A`) → `200`, `lastUsedAt !== null`, tanpa `rawToken`/`tokenHash`.
  6. **Cek Separation of Auth** (`POST /api/tokens` + `Bearer rawToken`) → `403 FORBIDDEN`.
  7. **Register User B & Uji IDOR** (`DELETE /api/tokens/<pat_A>` + `hb_session_B`) → `403 FORBIDDEN`.
  8. **Revoke PAT oleh Pemilik** (`DELETE /api/tokens/<pat_A>` + `hb_session_A`) → `200` (`revoked: true`).
  9. **Verifikasi Revoke Instan** (`GET /api/auth/me` + `Bearer rawToken`) → `401 UNAUTHORIZED`.
  10. **Logout & Re-Login** (`POST /api/auth/logout` → `hb_session` `Max-Age=0` → `POST /api/auth/login` → `200` + cookie baru valid di `/api/auth/me`).

---

## 4. Matriks Keterlacakan (*Traceability Matrix*)

| Kriteria `feature-auth-pat.md` / `SECURITY.md` | Test Case ID | Automated Test (`auth-pat-e2e.test.ts`) |
| :--- | :--- | :--- |
| Register sukses set `hb_session`, email unik (`409`), Zod (`400`) | `TC-AUTH-01`, `TC-AUTH-02`, `TC-AUTH-03` | `Grup A` |
| Login sukses `/me` (`200`), gagal generik (`401`), logout clear cookie | `TC-AUTH-04`, `TC-AUTH-05`, `TC-AUTH-06`, `TC-AUTH-07` | `Grup B` |
| Buat PAT plaintext 1x, simpan SHA-256, `lastUsedAt`, daftar tanpa secret | `TC-PAT-01`, `TC-PAT-02`, `TC-PAT-03`, `TC-PAT-04` | `Grup C` |
| Separation of Auth (`403`), IDOR (`403`), 404, revoke instan (`401`) | `TC-PAT-05`, `TC-PAT-06`, `TC-PAT-07`, `TC-PAT-08`, `TC-PAT-09` | `Grup C` |
| Zero Trust Board RBAC (`401` / `403` + TraceLog `DENIED` / `200`) | `TC-SEC-01` | `Grup D` |
| Full E2E Lifecycle 10 tahap | `TC-E2E-01` | `Grup E` |
