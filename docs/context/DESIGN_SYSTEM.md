# Design System — HarnesBoard v2

> **Status:** Draft v2 (Menunggu Review)  
> **Token Sumber:** `token-design.json` | **CSS Preview:** `project/v2/docs/ui/tokens.css`  
> **Estetika:** Monokrom (Hitam & Abu-abu) + Aksen Oranye, *Breathing Room* Lega, Grid Layout, *Hairline Divider* (`1px`), Ikon Datar Monokrom, Tipografi Sans-Serif

---

## 1. Prinsip Visual Utama

1. **Monokrom Disiplin + Oranye sebagai Sinyal Aksi:**
   - 90% antarmuka menggunakan spektrum hitam-putih-abu (`#FFFFFF`, `#FAFAFA`, `#F4F4F5`, `#E4E4E7`, `#71717A`, `#09090B`).
   - Warna aksen **Orange (`#F97316` / `#EA580C`)** dipakai secara hemat dan bermakna hanya untuk: aksi utama (*Primary Accent CTA*), indikator tab/kolom aktif, **Pin Revisi UI Studio (`OPEN`)**, fokus input, dan peringatan *Review Gate* (`REJECTED`).
2. **Breathing Room Lega:**
   - Setiap kartu memiliki padding minimal `20px`–`24px`, jarak antar elemen grid `20px`–`24px`, dan jarak antar bagian halaman `32px`–`48px`. Hindari tampilan padat/sesak.
3. **Grid Layout & Hairline Dividers (`1px`):**
   - Struktur halaman mengikuti grid 12-kolom yang presisi.
   - Pemisahan antar area menggunakan **garis tipis `1px solid #E4E4E7`** (*hairline divider*), bukan *drop-shadow* tebal atau gradasi berat.
4. **Flat Monochrome Icons:**
   - Seluruh ikon menggunakan SVG garis datar (`fill="none"`, `stroke="currentColor"`, `stroke-width="1.5"`, `stroke-linecap="round"`, `stroke-linejoin="round"`).
5. **Tipografi Sans-Serif Bersih:**
   - Font utama: `Geist` (`next/font/google`) — neo-grotesque modern yang halus, presisi tanpa kaku, dan tidak rounded.
   - Font monospace (`Geist Mono`) hanya untuk token PAT (`hb_pat_...`), versi dokumen (`v3`), dan referensi bukti kode (`file:line`).

---

## 2. Pemetaan Komponen Inti

| Komponen | Aturan Visual |
| :--- | :--- |
| **Button Primary** | Latar `#09090B`, teks `#FFFFFF`, radius `6px`, tinggi `40px`. |
| **Button Accent** | Latar `#F97316` (hover `#EA580C`), teks `#FFFFFF` — khusus aksi kunci (*Create Board*, *Submit Review*, *Generate PAT*). |
| **Button Secondary / Ghost** | Latar `#FFFFFF` dengan border hairline `1px solid #E4E4E7`, hover `#F4F4F5`. |
| **Kanban Card** | Latar `#FFFFFF`, border `1px solid #E4E4E7`, padding `20px`, divider hairline antara konten & footer metadata (status report + pin counter). |
| **Status Badge** | Bentuk kapsul/persegi tipis (`4px`): `VERIFIED` (hitam solid), `CLAIMED` (abu muda + border hairline), `REJECTED` / `OPEN PIN` (tint oranye `#FFF7ED` + teks `#C2410C` + border `#F97316`). |
| **KPI Metric Card** | Grid 4 kolom dengan border hairline, angka besar `28px` semibold, label uppercase `12px` tracking `0.04em`. |
| **UI Studio Pin** | Lingkaran `26px` berwarna `#F97316` dengan angka putih (untuk `OPEN`) atau `#71717A` (untuk `RESOLVED`). |

---

## 3. Daftar Template & Preview UI Studio (`project/v2/docs/ui/`)

Seluruh preview ditulis dalam **HTML + CSS statis murni** (tanpa `<script>`, aman untuk `<iframe sandbox="" />`):

- `tokens.css` — Variabel CSS & gaya komponen dasar (otomatis di-inline saat sinkronisasi ke UI Studio).
- **9 Template Komponen Modular (`TEMPLATE`):**
  - `template-foundation-palette.html` (`Layout`) — Palet Monokrom & Aksen Oranye.
  - `template-controls-inputs.html` (`Input`) — Tombol, Status Badge & Form Input.
  - `template-kanban-review-card.html` (`Card`) — Kartu Kanban & Review Gate Checklist.
  - `template-kpi-metrics.html` (`Data Display`) — 4 Kartu Metrik KPI Trace Log.
  - `template-iconography.html` (`Layout`) — Flat Monochrome Icons (1.5px stroke).
  - `template-modals-dialogs.html` (`Feedback`) — Modal Create Board, Create Card, Board Members RBAC, & Konfirmasi Cabut PAT.
  - `template-alerts-toasts.html` (`Feedback`) — Alert Review Gate (`422`), Toast, Action Dropdown, & Toggle Controls.
  - `template-discussion-empty-states.html` (`Data Display`) — Thread Komentar AI vs Human & Empty State.
  - `template-card-task-dialog.html` (`Feedback`) — Dialog Detail Kartu Tugas 2-Kolom (Deskripsi, Linked UI Studio Pins, Checklist Verifikasi Review Gate, Diskusi AI/Human, & Sidebar Metadata).
- `page-login.html` (`PAGE`, path `/login`) — Halaman autentikasi split grid.
- `page-register.html` (`PAGE`, path `/register`) — Halaman registrasi akun baru & onboarding 3 langkah.
- `page-dashboard.html` (`PAGE`, path `/`) — Dashboard daftar board.
- `page-board-workspace.html` (`PAGE`, path `/boards/[id]`) — Workspace 4 tab (fokus Tab 1 Kanban + panel Review Gate).
- `page-living-context.html` (`PAGE`, path `/boards/[id]#context`) — Tab 2 Living Context Hub (sidebar 1 folder datar, editor Markdown + preview, auto-versioning).
- `page-ui-studio.html` (`PAGE`, path `/boards/[id]#ui-studio`) — Tab 3 UI Studio Sandbox dengan Pin Revisi → `To Do`.
- `page-trace-log.html` (`PAGE`, path `/boards/[id]#trace-log`) — Tab 4 Trace Log dengan 4 metrik KPI & tabel kronologis.
- `page-settings.html` (`PAGE`, path `/settings`) — Manajemen PAT *Zero Trust*.
