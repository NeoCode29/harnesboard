# Feature Context: UI Studio Sandbox & Pin Revisi (`feature-ui-studio`)

> **Scope:** `FEATURE` | **Rute Web:** `/boards/[id]` (Tab 3 — UI Studio)  
> **Referensi Inti:** `PRD.md`, `DATABASE.md`, `API.md`, `SECURITY.md`, `BEHAVIOR.md`

---

## 1. Tujuan Fitur
Menyediakan ruang pratinjau visual HTML + CSS statis di dalam `iframe` terisolasi agar AI menerapkan pola ***UI-First Preview*** sebelum menulis kode UI real, serta memungkinkan tim memasang **Pin Revisi** langsung pada area preview yang otomatis terhubung ke kartu di kolom `To Do`.

## 2. Model & Endpoint/Tool Terkait
- **Model Prisma:** `UiPage`, `UiAnnotation` (dengan `posX`, `posY`, `width`, `height`), `Card`, `Column`, `TraceLog`
- **REST API:**
  - `GET /api/boards/[id]/ui-pages`, `PUT /api/boards/[id]/ui-pages`
  - `PATCH /api/boards/[id]/ui-pages/[pageId]` (edit HTML/CSS/metadata & toggle status `DRAFT` ↔ `APPROVED`, khusus session manusia)
  - `DELETE /api/boards/[id]/ui-pages/[pageId]` (khusus session manusia)
  - `POST /api/boards/[id]/ui-pages/[pageId]/annotations`
  - `PATCH /api/annotations/[pinId]` (update status `OPEN` ↔ `RESOLVED`, edit komentar, atau ubah area blok)
  - `DELETE /api/annotations/[pinId]` (hapus blok revisi & catat `TraceLog`)
- **MCP Tool:** `list_ui_pages`, `push_ui_page`, `resolve_ui_pin`

## 3. Alur & Aturan Bisnis (Acceptance Criteria)
1. **Dukungan `PAGE` dan `TEMPLATE` + Edit & Approval:**
   - User maupun AI dapat membuat/memperbarui halaman penuh (`kind: PAGE`, mis. `path: "/login"`) maupun komponen/template (`kind: TEMPLATE`, mis. `path: "template-kanban-card"`).
   - `PUT /api/boards/[id]/ui-pages` dan `push_ui_page` bersifat **idempoten** (*upsert* berdasarkan `@@unique([boardId, path])`).
   - Manusia dapat mengedit HTML/CSS/path halaman aktif melalui `PATCH /api/boards/[id]/ui-pages/[pageId]` dan mengubah status halaman antara `DRAFT` (default) dan `APPROVED`.
2. **Isolasi Preview (`iframe sandbox`) & Kontrol Viewport:**
   - `htmlContent` + `cssContent` digabungkan ke dokumen HTML statis dan dirender pada `<iframe sandbox="" srcDoc={...} />`.
   - Tidak ada eksekusi JavaScript dan tidak ada akses ke cookie/DOM Web HarnesBoard.
   - Canvas menyediakan switcher **Viewport** (`Desktop 1280px`, `Tablet 768px`, `Mobile 390px`), **Zoom** (`Fit` otomatis berbasis `ResizeObserver`, `50%`, `75%`, `100%`), serta **Tinggi Stage** (`560px`, `960px`, `1440px`) di dalam kontainer *scroll* luar agar *iframe* dan layer overlay blok revisi ikut ter-scale dan ter-scroll secara sinkron.
3. **Blok Area Revisi → Otomatis ke Kolom `To Do`:**
   - User menarik (*drag*) persegi panjang pada layer overlay preview untuk menandai area `(posX, posY, width, height)` dalam satuan persentase (atau klik cepat untuk area default `22%×12%`) dan menuliskan `comment`.
   - Jika `cardId` tidak disertakan, backend dalam 1 transaksi:
     1. Mencari kolom `To Do` pada board terkait.
     2. Membuat `Card` baru di kolom `To Do` (judul otomatis `[UI Revisi] <Title>: <ringkasan>`, prioritas `HIGH`, tag `["ui-revision"]`).
     3. Membuat `UiAnnotation` (`status: OPEN`) yang menautkan `cardId` tersebut.
     4. Mencatat `TraceLog` (`UI_PIN` / `OPEN`).
   - User dapat mengedit komentar/koordinat area (*reselect-edit*) atau menghapus blok revisi melalui `PATCH`/`DELETE /api/annotations/[pinId]`.
4. **Penyelesaian Blok Revisi (`RESOLVED`):**
   - Setelah AI memperbarui preview (`push_ui_page`) dan kode UI real, AI memanggil `resolve_ui_pin(pinId, resolutionNote)`.
   - Status pin berubah menjadi `RESOLVED`, komentar resolusi ditambahkan ke kartu tertaut, dan tercatat di `TraceLog` (`UI_PIN` / `RESOLVED`).
   - Kartu terkait baru dapat masuk ke `Done` jika tidak ada lagi blok revisi `OPEN`.

## 4. Keamanan & Trace Log
- Sanitasi `htmlContent` (hapus tag `<script>` dan atribut event `on*`) dan blokir `javascript:` URL serta CSS `expression()` di HTML/CSS.
- Validasi `path` dengan regex `^[a-zA-Z0-9/_#-]+$` tanpa `..`.

## 5. Skenario Uji Wajib
- [x] `push_ui_page` dua kali dengan `(boardId, path)` sama → melakukan update tanpa duplikat.
- [x] `updateUiPage` (`PATCH`) memperbarui HTML/CSS dengan sanitasi & mengubah status `DRAFT` → `APPROVED` serta menolak konflik `path` (`409`).
- [x] Membuat `UiAnnotation` baru tanpa `cardId` → otomatis membuat 1 `Card` di kolom `To Do` dan menautkannya.
- [x] Mengedit komentar/area blok revisi (`PATCH /api/annotations/[pinId]`) dan menghapus blok revisi (`DELETE /api/annotations/[pinId]`).
- [x] Pin `OPEN` menahan kartu masuk ke `Done` (`422`), setelah `resolve_ui_pin` + laporan `VERIFIED` → berhasil masuk `Done`.
- [x] Payload `htmlContent` berisi `<script>alert(1)</script>` → tidak tereksekusi di preview `iframe`.
