# UI Standards & Governance Rules — HarnesBoard v2

> Diselaraskan dengan `docs/context/DESIGN_SYSTEM.md` dan `docs/context/token-design.json`.

## 1. Single Source of Truth: Design Tokens & Preview UI
- Acuan tunggal token warna, tipografi, spacing, dan radius adalah **`docs/context/token-design.json`** (dengan CSS preview di **`docs/ui/tokens.css`**).
- Seluruh template komponen dan preview halaman statis berada di **`docs/ui/`** (`template-components.html`, `template-modals-states.html`, dan 8 `page-*.html`).
- Sinkronkan perubahan `docs/ui/` ke UI Studio NeoKanban dengan `npx tsx scripts/kanban.ts ui:sync`.

## 2. Estetika Wajib HarnesBoard v2
- **Monokrom Disiplin + Aksen Oranye:** 90% antarmuka menggunakan spektrum `#FFFFFF`, `#FAFAFA`, `#F4F4F5`, `#E4E4E7`, `#71717A`, `#09090B`. Warna oranye (`#F97316` / `#EA580C`) hanya untuk CTA utama, indikator tab aktif, Pin Revisi `OPEN`, focus ring, dan alert `REJECTED`.
- **Breathing Room & Hairline Divider:** Padding kartu `20px`–`24px`, gap grid `20px`–`24px`, pemisah tipis `1px solid #E4E4E7` (tanpa drop-shadow tebal atau gradasi berat).
- **Tipografi & Ikon:** Font `Geist` (`next/font/google`) + `Geist Mono` (khusus PAT, versi dokumen, `file:line`), ikon SVG garis datar monokrom (`stroke-width="1.5"`).

## 3. Keamanan UI Studio & Aksesibilitas (WCAG AA)
- Seluruh preview HTML+CSS di `docs/ui/` harus statis murni tanpa `<script>` dan dirender di `<iframe sandbox="" />`.
- Kontras teks memenuhi WCAG AA ($\ge 4.5:1$), setiap elemen interaktif mendukung 6 state (Default, Hover, Active, Focus-Visible, Disabled, Loading).
- Hindari inline style pada komponen React kecuali koordinat dinamis pin revisi (`posX`, `posY`).
