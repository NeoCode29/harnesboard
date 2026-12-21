# Spesifikasi API & Remote MCP — HarnesBoard v2

> **Status:** Draft v2 (Menunggu Review)  
> **Cakupan:** REST API Web HarnesBoard (`/api/*`) & Remote MCP Server (`/api/mcp` — 13 Core Tools)  
> **Referensi Terkait:** `PRD.md`, `ARCHITECTURE.md`, `DATABASE.md`, `SECURITY.md`

---

## 1. Konvensi Umum REST API

### A. Autentikasi
Web HarnesBoard mendukung dua mekanisme autentikasi sesuai asal pemanggil:
1. **Web UI (Browser):** Cookie HTTP-only `hb_session` berisi JWT sesi pengguna.
2. **CLI Harness & Remote MCP Client:** Header `Authorization: Bearer hb_pat_<token>` yang diverifikasi terhadap `PersonalAccessToken.tokenHash` (SHA-256).

### B. Format Respons Standar
Seluruh endpoint mengembalikan `Content-Type: application/json`:
- **Sukses (`200` / `201`):**
  ```json
  { "data": { ... } }
  ```
- **Gagal (`4xx` / `5xx`):**
  ```json
  {
    "error": "Pesan kesalahan yang jelas",
    "code": "REVIEW_GATE_BLOCKED",
    "details": []
  }
  ```

### C. Kode Status HTTP Baku
| Kode | Arti | Penggunaan Utama |
| :--- | :--- | :--- |
| `200` | OK | Permintaan berhasil dibaca/diperbarui (termasuk akses PAT anggota board). |
| `201` | Created | Resource baru berhasil dibuat (board, card, token, annotation). |
| `400` | Bad Request | Payload tidak valid (gagal validasi Zod). |
| `401` | Unauthorized | Tidak ada sesi/PAT, PAT salah, atau PAT sudah dicabut. |
| `403` | Forbidden | User terautentikasi, tetapi bukan anggota board atau tidak punya hak `OWNER`. |
| `404` | Not Found | Resource tidak ditemukan. |
| `409` | Conflict | Duplikasi data unik (email, `fileName`, `path` UiPage). |
| `422` | Unprocessable Entity | Pelanggaran aturan bisnis (*Review Gate* belum terpenuhi / pin UI masih `OPEN`). |

---

## 2. Daftar Endpoint REST API

### A. Autentikasi (`/api/auth/*`)
| Method | Endpoint | Auth | Deskripsi |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Publik | Registrasi akun baru (`email`, `name`, `password`) dan set cookie `hb_session`. |
| `POST` | `/api/auth/login` | Publik | Login email + password (`bcryptjs`), set cookie `hb_session`. |
| `POST` | `/api/auth/logout` | Session | Hapus cookie `hb_session`. |
| `GET` | `/api/auth/me` | Session / PAT | Mengembalikan profil user aktif (`id`, `email`, `name`, `avatarUrl`). |

### B. Manajemen Personal Access Token (`/api/tokens/*`)
| Method | Endpoint | Auth | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/tokens` | Session | Daftar PAT milik user aktif (hanya `id`, `name`, `tokenHint`, `lastUsedAt`, `createdAt`). |
| `POST` | `/api/tokens` | Session | Membuat PAT baru (`name`). Mengembalikan token asli (`hb_pat_...`) **hanya sekali** pada respons ini. |
| `DELETE` | `/api/tokens/[id]` | Session | Mencabut PAT milik user aktif. Token yang dicabut langsung menghasilkan `401`. |

### C. Board & Anggota (`/api/boards/*`)
| Method | Endpoint | Auth | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/boards` | Session / PAT | Daftar board milik sendiri (`OWNER`) dan board kolaborasi (`COLLABORATOR`). |
| `POST` | `/api/boards` | Session | Membuat board baru. Otomatis membuat **5 kolom tetap** (`Backlog`, `To Do`, `In Progress`, `Review`, `Done`) dan membiarkan `ContextDoc` **kosong**. |
| `GET` | `/api/boards/[id]` | Member | Detail board beserta 5 kolom, kartu, anggota, dan ringkasan status. |
| `PATCH` | `/api/boards/[id]` | `OWNER` | Memperbarui `title`, `description`, atau `isFavorite`. |
| `DELETE` | `/api/boards/[id]` | `OWNER` | Menghapus board beserta seluruh data turunannya. |
| `POST` | `/api/boards/[id]/members` | `OWNER` | Mengundang kolaborator berdasarkan `email` (default role `COLLABORATOR`). |
| `DELETE` | `/api/boards/[id]/members/[userId]` | `OWNER` | Menghapus anggota dari board. |

### D. Kartu Kanban, Review Gate & Komentar (`/api/cards/*`)
| Method | Endpoint | Auth | Deskripsi |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/boards/[id]/cards` | Member | Membuat kartu baru pada kolom tertentu (default `Backlog` atau `To Do`). |
| `GET` | `/api/cards/[cardId]` | Member | Detail kartu, `reportStatus`, `reportItems`, komentar, dan daftar `UiAnnotation` terkait. |
| `PATCH` | `/api/cards/[cardId]` | Member | Memperbarui `title`, `description`, `priority`, atau `tags`. |
| `DELETE` | `/api/cards/[cardId]` | Member | Menghapus kartu. |
| `POST` | `/api/cards/[cardId]/move` | Member | Memindah kartu ke kolom tujuan (`targetColumn`, `order`) dengan validasi **Review Gate**:<br>• `→ Review`: ditolak (`422`) jika `reportStatus` adalah `NONE` atau `REJECTED`.<br>• `→ Done`: ditolak (`422`) jika `reportStatus !== 'VERIFIED'` atau masih ada `UiAnnotation` berstatus `OPEN`. |
| `POST` | `/api/cards/[cardId]/report` | Member (AI/User) | Mengirim *Context Report* (`items: [{ id, rule, file, lines }]`). Mengubah `reportStatus` → `CLAIMED` dan mencatat `TraceLog` (`CONTEXT_REPORT` / `CLAIMED`). |
| `PATCH` | `/api/cards/[cardId]/report/verify` | Session (Human) | Reviewer menandai tiap item `VERIFIED` atau `REJECTED` + opsional `note` & komentar perbaikan. Menghitung *Context Adherence Score*, menaikkan `revisionCount` bila ada `REJECTED`, memperbarui `reportStatus`, dan mencatat `TraceLog` (`CONTEXT_REPORT` / `VERIFIED` atau `REJECTED`). |
| `POST` | `/api/cards/[cardId]/comments` | Member | Menambahkan komentar pada kartu (`content`, `isAiGenerated`). |

### E. Living Context Hub (`/api/boards/[id]/context/*`)
| Method | Endpoint | Auth | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/boards/[id]/context` | Member | Daftar seluruh dokumen di folder datar `docs/context/` beserta `fileName`, `scope`, `version`, dan `updatedAt`. |
| `GET` | `/api/boards/[id]/context/[fileName]` | Member | Mengambil isi dokumen spesifik (mendukung query `?localVersion=N` untuk deteksi `OUTDATED` dan pencatatan `TraceLog` `CONTEXT_PULL`). |
| `PUT` | `/api/boards/[id]/context/[fileName]` | Member | *Upsert* dokumen (`title`, `scope`, `content`). Jika dokumen sudah ada, `version` otomatis bertambah `+1`. |
| `DELETE` | `/api/boards/[id]/context/[fileName]` | Member | Menghapus dokumen konteks dari board. |

### F. UI Studio & Pin Revisi (`/api/boards/[id]/ui-pages/*`)
| Method | Endpoint | Auth | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/boards/[id]/ui-pages` | Member | Daftar `UiPage` (`PAGE` & `TEMPLATE`) beserta jumlah pin `OPEN` / `RESOLVED`. |
| `PUT` | `/api/boards/[id]/ui-pages` | Member | *Upsert* `UiPage` secara idempoten berdasarkan `(boardId, path)` (`kind`, `title`, `path`, `description`, `htmlContent`, `cssContent`, `status`). |
| `DELETE` | `/api/boards/[id]/ui-pages/[pageId]` | Member | Menghapus halaman/template UI Studio. |
| `POST` | `/api/boards/[id]/ui-pages/[pageId]/annotations` | Member | Memasang **Pin Revisi** (`posX`, `posY`, `comment`, opsional `cardId`). Jika `cardId` kosong, backend otomatis membuat `Card` baru di kolom **`To Do`** dan menautkannya. Mencatat `TraceLog` (`UI_PIN` / `OPEN`). |
| `PATCH` | `/api/annotations/[pinId]` | Member | Mengubah status pin (`RESOLVED` / `OPEN`). Saat berubah ke `RESOLVED`, mencatat `TraceLog` (`UI_PIN` / `RESOLVED`). |

### G. Trace Log & Metrik (`/api/boards/[id]/trace-logs`)
| Method | Endpoint | Auth | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/boards/[id]/trace-logs` | Member | Mengembalikan 4 ringkasan metrik (*Context Adherence Score*, *Total Revisi*, *MCP Call Success/Denied*, *UI Pins Open/Resolved*) dan daftar log kronologis dengan filter opsional (`?category=`, `?status=`, `?cardId=`, `?limit=`). |

---

## 3. Spesifikasi Remote MCP Server (`/api/mcp`) — 13 Core Tools

Endpoint **`POST /api/mcp`** menjalankan **Remote MCP Server (*Streamable HTTP*)** menggunakan `@modelcontextprotocol/sdk` dengan validasi Zod. Setiap pemanggilan tool wajib membawa header `Authorization: Bearer hb_pat_...` dan otomatis dicatat ke `TraceLog` (`category: 'MCP_CALL'`, status `SUCCESS` atau `DENIED`).

| # | Nama Tool | Kelompok | Input Utama (Zod) | Perilaku & Side-Effect |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `list_boards` | Kanban | *(kosong)* | Mengembalikan daftar board yang dapat diakses pemilik PAT. |
| 2 | `get_board` | Kanban | `{ boardId }` | Mengembalikan 5 kolom tetap, kartu di dalamnya, dan ringkasan pin UI terbuka. |
| 3 | `get_card` | Kanban | `{ cardId }` | Mengembalikan detail kartu, `reportStatus`, `reportItems`, komentar, dan pin UI terkait. |
| 4 | `create_card` | Kanban | `{ boardId, columnTitle?, title, description?, priority?, tags? }` | Membuat kartu baru (default kolom `Backlog`). |
| 5 | `move_card` | Kanban | `{ cardId, targetColumn }` | Memindah kartu antar kolom. **Review Gate:** menolak pindah ke `Review` jika laporan belum dikirim, dan **selalu menolak** AI memindah kartu ke `Done` (*Never Auto-Done*). |
| 6 | `list_context_docs` | Living Context | `{ boardId }` | Mengembalikan daftar `fileName`, `scope`, dan `version` dokumen di `docs/context/`. |
| 7 | `pull_context_doc` | Living Context | `{ boardId, fileName, localVersion? }` | Mengambil isi + `version` dokumen. Mencatat `TraceLog` (`CONTEXT_PULL`: `SUCCESS` atau `OUTDATED` jika `localVersion < version`). |
| 8 | `push_context_doc` | Living Context | `{ boardId, fileName, title, scope, content }` | *Upsert* dokumen konteks dan menaikkan `version` otomatis. |
| 9 | `list_ui_pages` | UI Studio | `{ boardId, kind? }` | Mengembalikan daftar `UiPage` (`PAGE` / `TEMPLATE`) beserta daftar pin `OPEN`. |
| 10 | `push_ui_page` | UI Studio | `{ boardId, kind, title, path, htmlContent, cssContent?, description? }` | *Upsert* preview HTML+CSS statis ke UI Studio (*UI-First Preview*). |
| 11 | `resolve_ui_pin` | UI Studio | `{ pinId, resolutionNote? }` | Menandai pin revisi sebagai `RESOLVED` dan mencatat `TraceLog` (`UI_PIN` / `RESOLVED`). |
| 12 | `submit_context_report` | Report | `{ cardId, items: [{ id, rule, file, lines }] }` | Mengirim daftar bukti implementasi (`CLAIMED`) dan mencatat `TraceLog` (`CONTEXT_REPORT` / `CLAIMED`). |
| 13 | `add_card_comment` | Comment | `{ cardId, content }` | Menambahkan komentar progres atas nama AI (`isAiGenerated: true`). |

> **Catatan:** Tool verifikasi laporan (`VERIFIED`/`REJECTED`) sengaja **tidak** diekspos ke MCP Server agar AI tidak dapat memverifikasi klaimnya sendiri (*Separation of Duties*).
