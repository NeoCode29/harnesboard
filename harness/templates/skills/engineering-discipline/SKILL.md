---
name: engineering-discipline
description: Disiplin TDD Red-Green-Refactor, TypeScript strict tanpa any, dan debugging sistematis sebelum Pre-flight Gate.
---

# Skill: Engineering Discipline

## 1. Siklus TDD (Red-Green-Refactor)
1. **RED:** Tulis unit/integration test yang gagal terlebih dahulu untuk spesifikasi aturan bisnis.
2. **GREEN:** Tulis implementasi bersih seminimal mungkin sampai test lulus 100%.
3. **REFACTOR:** Rapikan duplikasi tanpa merusak test.

## 2. Standar Kode & Pre-Flight
- Patuhi `docs/context/CONVENTIONS.md` (`strict: true`, tanpa `any`, validasi Zod untuk seluruh input eksternal).
- Pisahkan logika bisnis inti ke modul service teruji agar dapat dipakai ulang.
- Jalankan `harness gate <cardId>` (`typecheck` → `lint` → `test`) sebelum mengajukan review.
