# Feature Context: Agentic Harness v2 Lokal (`feature-harness-cli`)

> **Scope:** `FEATURE` | **Lokasi Kode:** `project/v2/harness`  
> **Referensi Inti:** `PRD.md`, `ARCHITECTURE.md`, `BEHAVIOR.md`, `CONVENTIONS.md`

---

## 1. Tujuan Fitur
Menyediakan utilitas lokal ringan (*Agentic Harness v2*) di repositori proyek target yang membungkus: (1) CLI sinkronisasi & *pre-flight gate*, (2) protokol perilaku ringkas `AGENTS.md` (< 100 baris), dan (3) **4 Local AI Skills** di `.agents/skills/` (Opsi A, tanpa tabel database di Web).

## 2. Komponen & Perintah CLI
Dijalankan dengan TypeScript (`tsx`) + Node.js *native `fetch`* (tanpa dependensi berat), membaca konfigurasi dari `harnesboard.config.json` (`baseUrl`, `boardId`, `pat` atau env `HARNESBOARD_PAT`):

1. **`harness init`**
   - Membuat `harnesboard.config.json` (dan menambahkannya ke `.gitignore` bila mengandung token).
   - Menyalin template `AGENTS.md` (< 100 baris) ke root proyek target.
   - Menyalin 4 Local AI Skills ke `.agents/skills/`:
     - `kanban-workflow/SKILL.md`
     - `ui-ux-designer/SKILL.md` (adaptasi `NeoCode29/ui-ux-designer-skill` dengan target `docs/context/` & `docs/ui/`)
     - `engineering-discipline/SKILL.md`
     - `security-audit/SKILL.md`
   - Membuat folder datar `docs/context/` dan `docs/ui/`.
2. **`harness sync`**
   - `--pull`: Menarik seluruh `ContextDoc` dari Web ke `docs/context/` dan menyimpan manifest versi lokal (`.harnesboard-manifest.json`).
   - `--push`: Mendorong perubahan file di `docs/context/` ke Web (`PUT /api/boards/[id]/context/[fileName]`) sehingga `version` naik otomatis.
   - `--ui`: Menyinkronkan file HTML + CSS statis di `docs/ui/` ↔ `UiPage` di UI Studio.
3. **`harness status`**
   - Menampilkan daftar kartu aktif (`To Do`, `In Progress`, `Review`), jumlah pin UI `OPEN`, serta perbandingan versi `docs/context/` lokal vs server (`UP_TO_DATE` / `OUTDATED`).
4. **`harness gate <cardId>`**
   - Menjalankan pemeriksaan lokal berurutan: `typecheck` → `lint` → `test`.
   - Mengecek ke server apakah versi konteks lokal tidak `OUTDATED` dan apakah kartu memiliki pin `OPEN` yang belum ditutup.
   - Mengembalikan exit code `0` (siap `submit_context_report`) atau `1` dengan daftar item yang masih gagal.

## 3. Keamanan & Trace Log
- Seluruh panggilan HTTP dari CLI memakai header `Authorization: Bearer <PAT>` ke REST API Web HarnesBoard (tidak pernah menyentuh `DATABASE_URL`).
- Validasi nama file lokal sebelum `--push` agar sesuai pola datar `^[A-Za-z0-9._-]+\.(md|json)$`.

## 4. Skenario Uji Wajib
- [ ] `harness init` menghasilkan `AGENTS.md` (< 100 baris), 4 folder skill di `.agents/skills/`, `docs/context/`, dan `docs/ui/`.
- [ ] `harness sync --push` lalu `harness sync --pull` menjaga keselarasan konten dan manifest `version`.
- [ ] `harness status` mendeteksi dokumen `OUTDATED` saat versi di Web lebih baru dari lokal.
- [ ] `harness gate <cardId>` mengembalikan exit code non-zero jika `typecheck`/`test` gagal atau ada pin UI `OPEN`.
