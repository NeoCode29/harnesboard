// AUTO-GENERATED FILE — DO NOT EDIT MANUALLY.
// Source of truth: project/v2/harness/templates/
// Regenerate via: cd project/v2/harness && npm run sync:bundle

export type HarnessFilePolicy = "managed" | "create_only";
export type HarnessMergeStrategy =
  | "managed_block"
  | "overwrite_if_clean"
  | "create_only";

export interface HarnessTemplateFile {
  path: string;
  policy: HarnessFilePolicy;
  mergeStrategy: HarnessMergeStrategy;
  sha256: string;
  content: string;
}

export interface HarnessBundleData {
  harnessVersion: string;
  managedBlockMarkers: {
    start: string;
    end: string;
  };
  directories: string[];
  gitignoreEntries: string[];
  protectedPatterns: string[];
  deprecatedPaths: string[];
  files: HarnessTemplateFile[];
}

export const HARNESS_BUNDLE: HarnessBundleData = {
  "harnessVersion": "2.0.0",
  "managedBlockMarkers": {
    "start": "<!-- HARNESBOARD:MANAGED:START -->",
    "end": "<!-- HARNESBOARD:MANAGED:END -->"
  },
  "directories": [
    "docs/context",
    "docs/ui",
    ".agents/skills"
  ],
  "gitignoreEntries": [
    "harnesboard.config.json",
    ".harnesboard-manifest.json"
  ],
  "protectedPatterns": [
    "docs/context/**",
    "docs/ui/**",
    "harnesboard.config.json",
    ".harnesboard-manifest.json",
    "src/**"
  ],
  "deprecatedPaths": [],
  "files": [
    {
      "path": "AGENTS.md",
      "policy": "managed",
      "mergeStrategy": "managed_block",
      "sha256": "9e662ea84c6d0e5cab82d28d79f1f604b835eed715a5d0ff896e3f08080d7b16",
      "content": "<!-- HARNESBOARD:MANAGED:START -->\n# AGENTS.md — HarnesBoard Agentic Harness v2\n\n> Protokol perilaku wajib AI Agent (< 100 baris). Seluruh agen wajib mematuhi 4 Aturan Emas berikut.\n\n## 1. Empat Aturan Emas (Non-Negotiable)\n1. **Context-First:** Wajib cek `docs/context/INDEX.md` dan status versi (`harness status` / `list_context_docs`) sebelum menulis kode. Jika `OUTDATED`, wajib tarik pembaruan (`harness sync --pull` / `pull_context_doc`).\n2. **UI-First Preview:** Untuk setiap tugas UI/UX, wajib buat/perbarui preview HTML+CSS statis di `docs/ui/` dan dorong ke UI Studio (`push_ui_page` / `harness sync --ui`) **sebelum** menulis kode UI real.\n3. **Pre-flight Gate:** Wajib jalankan `harness gate <cardId>` (`typecheck` → `lint` → `test` + cek pin `OPEN`) hingga lulus 100% sebelum mengirim *Context Report*.\n4. **Never Auto-Done:** AI **dilarang** memindahkan kartu ke `Done`. Berhenti di kolom `Review` setelah `submit_context_report` dan `move_card(cardId, \"Review\")`. Hanya reviewer manusia yang memindahkan ke `Done`.\n\n## 2. Siklus Kerja 3-Stage\n- **Stage 1 — Planner:** Baca detail kartu (`get_card`), komentar, pin UI terkait, dan dokumen `docs/context/`. Pindah kartu ke `In Progress`.\n- **Stage 2 — Worker:** Implementasikan fitur dengan disiplin TDD dan skill lokal yang relevan (`.agents/skills/`). Untuk pin UI `OPEN`, perbaiki preview + kode lalu tutup dengan `resolve_ui_pin`.\n- **Stage 3 — Checker:** Jalankan `harness gate <cardId>`, kirim *Context Report* berisi bukti `file:line` nyata (`submit_context_report`), lalu pindahkan ke `Review` (`move_card`).\n\n## 3. Local AI Skills (`.agents/skills/`)\n- `kanban-workflow` — Siklus kartu 5 kolom, Review Gate, & format Context Report anti-halusinasi.\n- `ui-ux-designer` — Progressive disclosure, Anti-AI-Slop, audit `file:line`, output ke `docs/context/` & `docs/ui/`.\n- `engineering-discipline` — TDD Red-Green-Refactor, TypeScript strict, & debugging sistematis.\n- `security-audit` — Validasi input Zod, PAT/Auth/RBAC, & sanitasi sebelum laporan dikirim.\n\n## 4. Bootstrap, Sinkronisasi & Perintah CLI\nBootstrap atau upgrade harness lokal dapat dilakukan otomatis via Remote MCP tool `get_harness_bundle` (`mode: \"init\" | \"upgrade\"`) atau CLI:\n```bash\nnpx tsx harness/src/cli.ts init\nnpx tsx harness/src/cli.ts sync --pull | --push | --ui\nnpx tsx harness/src/cli.ts status\nnpx tsx harness/src/cli.ts gate <cardId>\n```\n<!-- HARNESBOARD:MANAGED:END -->\n\n<!-- Tambahkan aturan khusus proyek di bawah garis ini (tetap dipertahankan saat upgrade harness) -->\n"
    },
    {
      "path": ".agents/skills/kanban-workflow/SKILL.md",
      "policy": "managed",
      "mergeStrategy": "overwrite_if_clean",
      "sha256": "c97a589ba08c0f0fc26bf35590e06e3cce0f08098ea78b2f3f6fca9e58ff6b26",
      "content": "---\nname: kanban-workflow\ndescription: Siklus 3-Stage (Planner -> Worker -> Checker), Review Gate, dan format Context Report anti-halusinasi pada HarnesBoard v2.\n---\n\n# Skill: Kanban Workflow & Review Gate\n\n## 1. Aturan Transisi 5 Kolom Tetap\n- `Backlog` → `To Do` → `In Progress` → `Review` → `Done` (Human Only).\n- Sebelum mengambil kartu, panggil `get_card(cardId)` untuk membaca deskripsi, komentar revisi, dan `uiAnnotations` (`OPEN`).\n- Pindahkan ke `In Progress` via `move_card(cardId, \"In Progress\")` dan catat rencana singkat via `add_card_comment`.\n\n## 2. Format Wajib Context Report\nSetiap klaim pada `submit_context_report(cardId, items)` wajib menyertakan bukti lokasi nyata:\n```json\n{\n  \"id\": \"rule-id-unik\",\n  \"rule\": \"Referensi dokumen & aturan spesifik yang dipenuhi\",\n  \"file\": \"path/relatif/nyata.ts\",\n  \"lines\": \"18-34\"\n}\n```\n- **Anti-Halusinasi:** Dilarang mengarang path file atau nomor baris. Verifikasi nomor baris aktual sebelum mengirim.\n- Setelah `submit_context_report`, panggil `move_card(cardId, \"Review\")` dan berhenti menunggu verifikasi manusia.\n"
    },
    {
      "path": ".agents/skills/ui-ux-designer/SKILL.md",
      "policy": "managed",
      "mergeStrategy": "overwrite_if_clean",
      "sha256": "8518a84d52e5ee4301661e04e85a2cd751cd7c60cc582ef4536a8372cc4990bb",
      "content": "---\nname: ui-ux-designer\ndescription: Adaptasi NeoCode29/ui-ux-designer-skill (progressive disclosure, Anti-AI-Slop, audit file:line) dengan output ke docs/context/ & docs/ui/ UI Studio.\n---\n\n# Skill: UI/UX Designer (UI-First Preview)\n\n## 1. Prinsip Anti-AI-Slop & Progressive Disclosure\n- Baca `docs/context/DESIGN_SYSTEM.md` dan `docs/context/token-design.json` sebelum merancang antarmuka.\n- Hindari tampilan generik/padat: jaga *breathing room* lega (`20px`–`24px`), *hairline divider* `1px`, tipografi jelas, dan kontras WCAG AA ($\\ge 4.5:1$).\n- Gunakan warna aksen secara hemat hanya untuk sinyal aksi utama, status aktif, dan peringatan kritis.\n\n## 2. Alur Wajib UI-First Preview\n1. Buat atau perbarui preview **HTML + CSS statis murni** (tanpa `<script>`) di `docs/ui/`.\n2. Dorong ke UI Studio via `push_ui_page` atau `harness sync --ui` sebelum menulis kode UI real di aplikasi.\n3. Jika ada **Pin Revisi (`OPEN`)**, perbaiki preview di `docs/ui/` + `push_ui_page`, perbaiki kode UI real, lalu tutup pin dengan `resolve_ui_pin(pinId, resolutionNote)`.\n4. Sertakan bukti `file:line` pada *Context Report*.\n"
    },
    {
      "path": ".agents/skills/engineering-discipline/SKILL.md",
      "policy": "managed",
      "mergeStrategy": "overwrite_if_clean",
      "sha256": "350c5ed91025a69ddfab1258b2681ad1e7625acec82a2c6095f1b1c178a2b21f",
      "content": "---\nname: engineering-discipline\ndescription: Disiplin TDD Red-Green-Refactor, TypeScript strict tanpa any, dan debugging sistematis sebelum Pre-flight Gate.\n---\n\n# Skill: Engineering Discipline\n\n## 1. Siklus TDD (Red-Green-Refactor)\n1. **RED:** Tulis unit/integration test yang gagal terlebih dahulu untuk spesifikasi aturan bisnis.\n2. **GREEN:** Tulis implementasi bersih seminimal mungkin sampai test lulus 100%.\n3. **REFACTOR:** Rapikan duplikasi tanpa merusak test.\n\n## 2. Standar Kode & Pre-Flight\n- Patuhi `docs/context/CONVENTIONS.md` (`strict: true`, tanpa `any`, validasi Zod untuk seluruh input eksternal).\n- Pisahkan logika bisnis inti ke modul service teruji agar dapat dipakai ulang.\n- Jalankan `harness gate <cardId>` (`typecheck` → `lint` → `test`) sebelum mengajukan review.\n"
    },
    {
      "path": ".agents/skills/security-audit/SKILL.md",
      "policy": "managed",
      "mergeStrategy": "overwrite_if_clean",
      "sha256": "8c0775f838e0729b8261cc94d508ecca9ed5f93d69e65272c454bfb55dc64f99",
      "content": "---\nname: security-audit\ndescription: Checklist validasi input, autentikasi PAT/JWT, RBAC, sanitasi XSS, dan manajemen secret sesuai docs/context/SECURITY.md.\n---\n\n# Skill: Security Audit\n\n## Checklist Wajib Sebelum `submit_context_report`\n1. **Validasi Input:** Seluruh payload API dan argumen tool divalidasi dengan skema Zod ketat.\n2. **Autentikasi & RBAC:** Endpoint terproteksi memverifikasi sesi/PAT (`401`) dan keanggotaan board (`403`) sebelum memproses data.\n3. **Kerahasiaan:** Tidak ada `passwordHash`, `tokenHash`, plaintext PAT, atau secret `.env` yang dikembalikan di respons API maupun di-commit ke Git.\n4. **Anti Path Traversal & XSS:** Validasi nama file/path terhadap `..`, sanitasi konten HTML/CSS statis dari `<script>`/`on*`/`javascript:`, dan gunakan `<iframe sandbox=\"\" />`.\n"
    }
  ]
};
