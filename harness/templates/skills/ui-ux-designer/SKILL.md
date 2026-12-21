---
name: ui-ux-designer
description: Adaptasi NeoCode29/ui-ux-designer-skill (progressive disclosure, Anti-AI-Slop, audit file:line) dengan output ke docs/context/ & docs/ui/ UI Studio.
---

# Skill: UI/UX Designer (UI-First Preview)

## 1. Prinsip Anti-AI-Slop & Progressive Disclosure
- Baca `docs/context/DESIGN_SYSTEM.md` dan `docs/context/token-design.json` sebelum merancang antarmuka.
- Hindari tampilan generik/padat: jaga *breathing room* lega (`20px`–`24px`), *hairline divider* `1px`, tipografi jelas, dan kontras WCAG AA ($\ge 4.5:1$).
- Gunakan warna aksen secara hemat hanya untuk sinyal aksi utama, status aktif, dan peringatan kritis.

## 2. Alur Wajib UI-First Preview
1. Buat atau perbarui preview **HTML + CSS statis murni** (tanpa `<script>`) di `docs/ui/`.
2. Dorong ke UI Studio via `push_ui_page` atau `harness sync --ui` sebelum menulis kode UI real di aplikasi.
3. Jika ada **Pin Revisi (`OPEN`)**, perbaiki preview di `docs/ui/` + `push_ui_page`, perbaiki kode UI real, lalu tutup pin dengan `resolve_ui_pin(pinId, resolutionNote)`.
4. Sertakan bukti `file:line` pada *Context Report*.
