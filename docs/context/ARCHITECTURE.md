# Arsitektur Sistem — HarnesBoard v2 & Harness v2

> **Status:** Draft v2 (Remote MCP)  
> **Cakupan:** Web HarnesBoard v2 (+ Remote MCP Server 14 Core Tools), & Harness v2 Lokal (CLI + Behavior + Local AI Skills)

---

## 1. Gambaran Umum Arsitektur

HarnesBoard v2 menggunakan arsitektur **3-Layer Decoupled** dengan prinsip **PAT *Zero Trust*** dan **Remote MCP Server (*Streamable HTTP*)**: AI Agent (MCP Client di IDE) dan CLI Harness di laptop developer tidak pernah mengakses database PostgreSQL secara langsung, melainkan terhubung langsung ke endpoint `/api/mcp` dan REST API Web HarnesBoard menggunakan *Personal Access Token* (`hb_pat_...`).

```text
+-------------------------------------------------------------------+
|                    WORKSPACE PROYEK LOKAL                         |
|                                                                   |
|  [AI Agent di IDE (MCP Client)]  <--->  [Agentic Harness v2]      |
|   (Cursor / Claude / Antigravity)       - AGENTS.md (Behavior)    |
|                                         - .agents/skills/ (4)     |
|                                         - docs/context/ & ui/     |
|                                         - CLI (init/sync/status/  |
|                                           gate)                   |
+--------|--------------------------------------|-------------------+
         | Remote MCP (Streamable HTTP)         | REST API
         | + Authorization: Bearer <hb_pat_...> | + Bearer PAT
         v                                      v
+-------------------------------------------------------------------+
|                   WEB HARNESBOARD v2 (Next.js 16)                 |
|                                                                   |
|  - Remote MCP Server (/api/mcp — 13 Core Tools)                   |
|  - Auth & PAT Zero Trust (SHA-256)                                |
|  - Kanban Engine (Kanban + Review Gate)                           |
|  - Living Context Hub (Versioned Flat Docs)                       |
|  - UI Studio (iframe Sandbox + UiPage PAGE/TEMPLATE + Pin->To Do) |
|  - Trace Log Engine (4 Metrik + 4 Kategori Audit)                 |
+--------|----------------------------------------------------------+
         |  Prisma ORM 6
         v
+-------------------------------------------------------------------+
|                   PostgreSQL 16 (11 Model Inti)                   |
+-------------------------------------------------------------------+
```

---

## 2. Stack Teknologi

| Komponen | Teknologi Utama |
| :--- | :--- |
| **Web Frontend & API** | Next.js 16 (App Router, Turbopack), React 19, TypeScript (`strict`), Tailwind CSS v4, `@dnd-kit` |
| **ORM & Database** | Prisma ORM 6, PostgreSQL 16 (Docker) |
| **Autentikasi** | JWT Session Cookie (`hb_session`, Web) + PAT SHA-256 (`hb_pat_...`, MCP & CLI) |
| **MCP Server** | Remote MCP (*Streamable HTTP* di `/api/mcp`), `@modelcontextprotocol/sdk`, Zod |
| **Harness CLI** | TypeScript (`tsx`), Node.js *native fetch* (tanpa dependensi berat) |
| **UI Studio Sandbox** | `iframe` terisolasi (`sandbox`) untuk HTML + CSS statis |

---

## 3. Arsitektur Web HarnesBoard v2 (`project/v2/web`)

### A. 4 Rute Utama
1. `/login` & `/register` — Autentikasi berbasis `bcryptjs` + JWT Cookie.
2. `/` — Dashboard daftar Board (milik sendiri & kolaborasi). Board baru dimulai dengan *Living Context* **kosong**.
3. `/boards/[id]` — Workspace utama berisi **4 Tab**:
   - **Kanban:** 5 kolom tetap (`Backlog`, `To Do`, `In Progress`, `Review`, `Done`) + **Review Gate**:
     - `→ Review`: Wajib sudah ada *Context Report* (`CLAIMED`/`VERIFIED`). AI yang memanggil `move_card`.
     - `→ Done`: Wajib `reportStatus === 'VERIFIED'` dan nol pin revisi `OPEN`.
     - **Checklist Verifikasi:** Kartu di `Review` menampilkan checklist per poin klaim (`rule`, `file`, `lines`) dengan tombol `VERIFIED` / `REJECTED` dan kolom komentar perbaikan.
   - **Living Context:** Editor **1 folder datar** (`docs/context/`) dengan `version` naik otomatis setiap pembaruan.
   - **UI Studio:** Manajemen `UiPage` dengan `kind: 'PAGE' | 'TEMPLATE'` (HTML + CSS statis), preview `iframe` terisolasi, sinkronisasi dengan AI/CLI, serta **Pin Revisi** yang otomatis terhubung ke kartu di kolom `To Do`.
   - **Trace Log:** 4 kartu ringkasan metrik (*Context Adherence Score*, *Total Revisi*, *MCP Call Success/Denied*, *UI Pins Open/Resolved*) + tabel kronologis otomatis.
4. `/settings` — Pembuatan & pencabutan *Personal Access Token* (PAT).

---

## 4. Arsitektur Remote MCP Server v2 (`project/v2/web/src/app/api/mcp`) — 14 Core Tools

Berjalan langsung di dalam **Web HarnesBoard** sebagai endpoint **Remote MCP (*Streamable HTTP*)** sehingga setiap developer cukup mendaftarkan URL `/api/mcp` dan *Bearer* PAT pada konfigurasi MCP Client di IDE tanpa perlu menginstal atau membangun *bundle* server MCP secara lokal.

| Kelompok | Tools | Peran |
| :--- | :--- | :--- |
| **Kanban (5)** | `list_boards`, `get_board`, `get_card`, `create_card`, `move_card` | Kelola kartu & eksekusi *Review Gate* saat pindah kolom. |
| **Living Context (3)** | `list_context_docs`, `pull_context_doc`, `push_context_doc` | Sinkronisasi konteks berversi & deteksi `OUTDATED`. |
| **UI Studio (3)** | `list_ui_pages`, `push_ui_page`, `resolve_ui_pin` | Upload/sync `PAGE` & `TEMPLATE` HTML+CSS (*UI-First Preview*) dan tutup pin revisi setelah preview + kode diperbaiki. |
| **Report & Comment (2)** | `submit_context_report`, `add_card_comment` | Kirim bukti implementasi (`rule`, `file`, `lines`) & komentar progres AI. |
| **Harness Bootstrap & Upgrade (1)** | `get_harness_bundle` | Mengirim paket `AGENTS.md` + 4 Local AI Skills dari *single source of truth* (`npm run sync:bundle`) dengan pelacakan checksum SHA-256 & *managed-block* merge. |

---

## 5. Arsitektur Harness v2 (`project/v2/harness`)

Harness v2 berfungsi sebagai **kerangka kendali perilaku dan sinkronisasi lokal** di repo proyek target, terdiri dari **5 komponen**:

1. **Behavior Protocol (`AGENTS.md` < 100 baris):**
   - *Context-First:* Wajib baca/tarik `docs/context/` sebelum coding.
   - *UI-First Preview:* Wajib buat/update preview di **UI Studio** sebelum menulis kode UI real.
   - *Never Auto-Done:* AI hanya boleh memindah kartu hingga `Review`.
2. **4 Local AI Skills (`.agents/skills/` — Opsi A, tanpa tabel DB):**
   - `kanban-workflow` — Siklus 3-Stage (*Planner → Worker → Checker*), *Review Gate*, dan format *Context Report*.
   - `ui-ux-designer` — Diadaptasi dari `NeoCode29/ui-ux-designer-skill` (*progressive disclosure*, *Anti-AI-Slop*, audit `file:line`) dengan target output diarahkan ke `docs/context/` & `docs/ui/`.
   - `engineering-discipline` — Disiplin TDD, typecheck, dan debugging sistematis.
   - `security-audit` — Checklist validasi input, autentikasi, dan RBAC sebelum laporan dikirim.
3. **Flat Context & UI Workspace:**
   - `docs/context/` (1 folder datar) & `docs/ui/` (HTML+CSS lokal).
4. **CLI Harness (`init`, `sync`, `status`, `gate`):**
   - `init`: Inisialisasi `harnesboard.config.json`, `AGENTS.md`, `.agents/skills/`, dan folder `docs/context/` + `docs/ui/`.
   - `sync`: Sinkronisasi dua arah `--pull` / `--push` untuk `docs/context/` dan `--ui` untuk `docs/ui/` ↔ `UiPage`.
   - `status`: Cek kartu aktif & status versi konteks lokal vs server.
   - `gate <cardId>`: Jalankan *pre-flight check* lokal (`typecheck`/`lint`/`test`) dan cek kesiapan *Context Report*.
5. **Feedback Loop:**
   - Pin Revisi UI Studio (`To Do`) dan komentar `REJECTED` (`Review`) menjadi input iterasi perbaikan berikutnya.
