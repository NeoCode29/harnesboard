---
name: kanban-workflow
description: Siklus 3-Stage (Planner -> Worker -> Checker), Review Gate, dan format Context Report anti-halusinasi pada HarnesBoard v2.
---

# Skill: Kanban Workflow & Review Gate

## 1. Aturan Transisi 5 Kolom Tetap
- `Backlog` → `To Do` → `In Progress` → `Review` → `Done` (Human Only).
- Sebelum mengambil kartu, panggil `get_card(cardId)` untuk membaca deskripsi, komentar revisi, dan `uiAnnotations` (`OPEN`).
- Pindahkan ke `In Progress` via `move_card(cardId, "In Progress")` dan catat rencana singkat via `add_card_comment`.

## 2. Format Wajib Context Report
Setiap klaim pada `submit_context_report(cardId, items)` wajib menyertakan bukti lokasi nyata:
```json
{
  "id": "rule-id-unik",
  "rule": "Referensi dokumen & aturan spesifik yang dipenuhi",
  "file": "path/relatif/nyata.ts",
  "lines": "18-34"
}
```
- **Anti-Halusinasi:** Dilarang mengarang path file atau nomor baris. Verifikasi nomor baris aktual sebelum mengirim.
- Setelah `submit_context_report`, panggil `move_card(cardId, "Review")` dan berhenti menunggu verifikasi manusia.
