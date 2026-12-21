# Product Requirements Document (PRD) — HarnesBoard v2

> **Status:** Draft v2 (Menunggu Review)  
> **Lingkup:** Web HarnesBoard v2, MCP Server, & Harness CLI v2 (dengan Local AI Skills)

---

## 1. Visi & Tujuan Produk

**HarnesBoard v2** adalah platform manajemen tugas Kanban berbasis web yang dirancang khusus untuk **kolaborasi tim manusia dan AI Agent**. Masalah utama pengembangan perangkat lunak berbantuan AI saat ini adalah *context drift* (AI melupakan aturan proyek, konvensi kode, desain UI, atau hak akses seiring bertambahnya kode), ketiadaan pratinjau desain sebelum kode UI ditulis, serta ketiadaan bukti terverifikasi sebelum tugas dianggap selesai.

HarnesBoard v2 menyelesaikan masalah ini melalui empat pilar terpadu:
1. **Kanban dengan Review Gate:** Menjaga alur kerja dalam 5 kolom tetap, mewajibkan *Context Report* sebelum masuk `Review`, dan memverifikasi bukti kode lewat checklist reviewer sebelum masuk `Done`.
2. **Living Context Hub:** Sumber kebenaran tunggal (*single source of truth*) dalam **1 folder datar** (`docs/context/`) yang berversi otomatis dan dapat disinkronkan dua arah (`sync`) antara Web dan workspace lokal.
3. **UI Studio Sandbox (*UI-First Preview*):** Pratinjau halaman/template HTML + CSS statis di `iframe` terisolasi. AI **wajib membuat preview di UI Studio terlebih dahulu sebelum menulis kode UI real**, dan setiap **Pin Revisi** langsung terhubung ke kartu di kolom `To Do`.
4. **Trace Log & Evaluasi Empiris:** Pencatatan otomatis seluruh aktivitas AI dan manusia untuk transparansi audit dan pengukuran performa (*Skor Kepatuhan Konteks*, *Jumlah Revisi*, *Waktu Penyelesaian*).

---

## 2. Target Pengguna & Peran

| Aktor | Tipe | Peran & Tanggung Jawab Utama |
| :--- | :--- | :--- |
| **Project Owner** | Manusia | Membuat board, mengundang kolaborator, mengelola *Living Context*, membuat template/halaman UI Studio, memasang pin revisi, dan memverifikasi checklist *Context Report* di kolom `Review`. |
| **Collaborator** | Manusia | Anggota tim yang dapat mengelola kartu, mengedit konteks, membuat halaman/pin UI Studio, dan memverifikasi laporan AI pada board yang diikuti. |
| **AI Agent** | AI (via MCP + Harness) | Membaca konteks & skill lokal, membuat preview UI Studio sebelum coding UI real, menulis kode, menyelesaikan pin UI, mengirim *Context Report* (`CLAIMED`), serta memanggil `move_card` ke `Review`. |

---

## 3. Ruang Lingkup Fitur Utama

### A. 4 Rute Utama Aplikasi Web
1. `/login` & `/register` — Autentikasi pengguna berbasis email & password.
2. `/` — Dashboard daftar *Board* (milik sendiri dan kolaborasi). Saat board baru dibuat, **Living Context dimulai dalam keadaan kosong** (diisi melalui editor Web atau `harness sync --push` dari lokal).
3. `/boards/[id]` — Workspace utama proyek dengan **4 Tab**:
   - **Tab 1 — Kanban:**
     - **5 kolom tetap:** `Backlog`, `To Do`, `In Progress`, `Review`, `Done`.
     - **AI Move to Review:** Setelah mengirim *Context Report*, AI memanggil `move_card` untuk memindahkan kartu ke `Review`.
     - **Review Gate:** Kartu ditolak masuk `Review` jika *Context Report* belum dikirim (`NONE`/`REJECTED`), dan ditolak masuk `Done` jika belum `VERIFIED` atau masih ada Pin Revisi UI berstatus `OPEN`.
     - **Verifikasi Reviewer (Checklist + Komentar):** Di kolom `Review`, kartu menampilkan **checklist per poin klaim** (`rule`, `file`, `lines`). User menandai tiap poin `VERIFIED` atau `REJECTED`, dan dapat menulis **komentar perbaikan** jika ada revisi.
   - **Tab 2 — Living Context:**
     - Editor dokumen untuk **1 folder datar** (`docs/context/`) dengan `version` otomatis setiap kali disimpan.
     - Dokumen inti (*Core*): `INDEX.md`, `PRD.md`, `ARCHITECTURE.md`, `DATABASE.md`, `API.md`, `SECURITY.md`, `BEHAVIOR.md`, `DESIGN_SYSTEM.md`, `token-design.json`, `CONVENTIONS.md`.
     - Dokumen per fitur (*Feature*): `feature-*.md` di folder datar yang sama.
   - **Tab 3 — UI Studio:**
     - Mendukung pembuatan/unggah halaman **HTML + CSS statis** serta **template UI** baik oleh **user maupun AI** (via Web, MCP, dan sinkronisasi `docs/ui/`).
     - Preview dirender di `iframe` terisolasi (`sandbox`).
     - **Aturan Wajib UI-First:** Untuk tugas UI/UX, AI wajib membuat preview di UI Studio terlebih dahulu sebelum mengimplementasikan kode UI real.
     - **Pin Revisi → `To Do`:** Ketika user memasang pin revisi di area preview (`OPEN`), pin tersebut **langsung terhubung ke kartu di kolom `To Do`** agar segera dikerjakan AI. AI menandai pin `RESOLVED` setelah perbaikan selesai.
   - **Tab 4 — Trace Log:**
     - **4 kartu ringkasan metrik:**
       1. *Context Adherence Score (%)*
       2. *Total Revisi*
       3. *MCP Call (Success / Denied)*
       4. *UI Pins (Open / Resolved)*
     - **Tabel log kronologis:** `Waktu`, `Kategori`, `Pelaku`, `Kartu`, `Status`, `Skor / Jumlah Revisi`, `Detail`.
     - **4 kategori log:** `MCP_CALL` (`SUCCESS` | `DENIED`), `CONTEXT_PULL` (`SUCCESS` | `OUTDATED`), `UI_PIN` (`OPEN` | `RESOLVED`), `CONTEXT_REPORT` (`CLAIMED` | `VERIFIED` | `REJECTED`).
4. `/settings` — Manajemen *Personal Access Token* (PAT) untuk koneksi MCP & CLI Harness.

### B. Remote MCP Server (14 Core Tools di Web HarnesBoard)
- Berjalan langsung di dalam **Web HarnesBoard** melalui protokol **Remote MCP (*Streamable HTTP*)** pada endpoint `/api/mcp` (`@modelcontextprotocol/sdk`) menggunakan autentikasi *Bearer* PAT (*Zero Trust*, tanpa akses langsung ke `DATABASE_URL` dari laptop developer).
- Menyediakan 14 *core tools* untuk: **Kanban** (`list_boards`, `get_board`, `get_card`, `create_card`, `move_card`), **Living Context** (`list_context_docs`, `pull_context_doc`, `push_context_doc`), **UI Studio** (`list_ui_pages`, `push_ui_page`, `resolve_ui_pin`), **Context Report & Comment** (`submit_context_report`, `add_card_comment`), serta **Harness Bootstrap & Upgrade** (`get_harness_bundle` dengan *checksum* SHA-256 & *managed-block* merge). Sinkronisasi file dan *pre-flight gate* lokal tetap dapat dijalankan via **CLI Harness** (`init`, `sync`, `status`, `gate`).

### C. Harness v2 (CLI + Behavior + Local AI Skills)
- **CLI Harness:** Utilitas ringan lokal untuk `init`, `sync` (dua arah untuk `docs/context/` & `docs/ui/`), `status`, dan `gate <cardId>` (*pre-flight check* lokal).
- **Behavior (`AGENTS.md`):** Aturan wajib AI (*Never Auto-Done*, *UI-First Preview*, *Context-First*, *Pre-flight Gate*).
- **Local AI Skills (`.agents/skills/` — Opsi A, tanpa tabel DB di Web):**
  1. `kanban-workflow` — Siklus kartu, *Review Gate*, dan *Context Report*.
  2. `ui-ux-designer` — Diadaptasi dari `NeoCode29/ui-ux-designer-skill` (*progressive disclosure*, *Anti-AI-Slop*, audit `file:line`) dengan penyesuaian penyimpanan token/desain ke `docs/context/` dan preview ke `docs/ui/` / UI Studio.
  3. `engineering-discipline` — TDD, typecheck, dan debugging sistematis sebelum *Pre-flight Gate*.
  4. `security-audit` — Checklist validasi input, auth/PAT, dan *permission* sebelum laporan dikirim.

---

## 4. Kebutuhan Non-Fungsional & Keamanan

1. **Keamanan PAT (*Zero Trust*):**
   - Token disimpan sebagai hash SHA-256 di database (teks asli hanya tampil sekali saat dibuat).
   - Validasi ketat: token tidak valid/dihapus mengembalikan `401 Unauthorized`, token milik non-anggota board mengembalikan `403 Forbidden`, hanya anggota board yang mendapat `200 OK`.
2. **Isolasi UI Studio:** Preview HTML/CSS dirender dalam `iframe` dengan atribut `sandbox` agar skrip tidak dapat mengakses cookie/session aplikasi utama.
3. **Kinerja & Kesederhanaan:** Skema database dibatasi pada **11 model inti** tanpa modul *Skill/SkillFile* di Web, tanpa Vercel AI SDK, dan tanpa validator regex kaku.

---

## 5. Kriteria Keberhasilan (Berdasarkan Rancangan Pengujian)

1. **Uji Fungsional & Keamanan:** Seluruh fitur web, tool MCP, sinkronisasi Harness, pencatatan *Trace Log*, dan skenario PAT (`401`, `403`, `200`) berjalan tanpa error.
2. **A/B Testing (Skenario A vs HarnesBoard v2):** Terukur peningkatan pada **Skor Kepatuhan Konteks (%)**, penurunan **Jumlah Revisi (kali)**, dan efisiensi **Waktu Penyelesaian Tugas (menit)** melalui *blind review*.
3. **Uji Kelayakan Pengguna (SUS):** Skor rata-rata kuesioner *System Usability Scale* $\ge 75$.

---

## 6. Batasan Ruang Lingkup (*Out of Scope* v2)

- Tidak menyertakan tabel/modul *Skill* / *SkillFile* / *BoardSkill* di database Web (AI Skill dikelola lokal di `.agents/skills/`).
- Tidak menyertakan Vercel AI SDK (eksekusi AI dilakukan oleh agen di IDE melalui MCP).
- Tidak menggunakan skrip regex kaku untuk memvalidasi isi dokumen konteks dinamis.
- Tidak menyertakan *Canary Test* maupun *Escalation Test* dalam cakupan evaluasi.
