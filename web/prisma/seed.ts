import {
  ActorType,
  BoardRole,
  ContextScope,
  PinStatus,
  Priority,
  PrismaClient,
  ReportStatus,
  TraceCategory,
  UiPageKind,
} from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const DEFAULT_COLUMNS = [
  { title: "Backlog", order: 0, colorCode: "#71717a" },
  { title: "To Do", order: 1, colorCode: "#52525b" },
  { title: "In Progress", order: 2, colorCode: "#09090b" },
  { title: "Review", order: 3, colorCode: "#f97316" },
  { title: "Done", order: 4, colorCode: "#18181b" },
] as const;

const TEAM_USERS = [
  { email: "kresna@ikhlascipta.id", name: "Kresna Yuda", role: BoardRole.OWNER },
  { email: "andi@ikhlascipta.id", name: "Andi Rahman", role: BoardRole.COLLABORATOR },
  { email: "budi@ikhlascipta.id", name: "Budi Santoso", role: BoardRole.COLLABORATOR },
  { email: "citra@ikhlascipta.id", name: "Citra Dewi", role: BoardRole.COLLABORATOR },
] as const;

const DEMO_CONTEXT_DOCS = [
  {
    fileName: "PRD.md",
    title: "Product Requirements Document — Portal Mitra",
    scope: ContextScope.CORE,
    version: 2,
    order: 0,
    content: `# PRD — Portal Kolaborasi PT Ikhlas Cipta Teknologi

## 1. Tujuan Produk
Menjaga konsistensi kode dan desain UI pada kolaborasi 4 developer bersama AI Agent melalui Living Context berversi, Review Gate terverifikasi, dan UI Studio Sandbox.

## 2. Pilar Fungsional
- **Kanban & Review Gate:** Setiap klaim implementasi AI wajib menyertakan bukti \`file:line\` sebelum pindah ke \`Review\` dan hanya dapat masuk \`Done\` setelah diverifikasi manusia.
- **Living Context Hub:** Sumber kebenaran tunggal di folder datar \`docs/context/\` dengan auto-versioning.
- **UI Studio Sandbox:** Preview HTML+CSS statis terisolasi (\`sandbox=""\`) dengan Pin Revisi otomatis ke \`To Do\`.
- **Trace Log:** Pencatatan kronologis *append-only* untuk metrik *Context Adherence Score* dan audit keamanan PAT.
`,
  },
  {
    fileName: "ARCHITECTURE.md",
    title: "Arsitektur 3-Layer Decoupled & Remote MCP",
    scope: ContextScope.CORE,
    version: 3,
    order: 1,
    content: `# Arsitektur Sistem

## Layering
1. **Workspace Lokal (Harness CLI + IDE MCP Client):** Terhubung via Bearer PAT (\`hb_pat_...\`), tidak pernah mengakses PostgreSQL langsung.
2. **Web Application & Remote MCP (\`/api/mcp\`):** Next.js 16 App Router, React 19, TypeScript \`strict\`, Zod validator, shared business logic di \`src/lib/services/\`.
3. **Database Layer:** PostgreSQL 16 (11 model inti) melalui Prisma ORM 6.

## Aturan Keamanan
- PAT disimpan sebagai hash SHA-256 (plaintext hanya tampil 1x).
- Non-member board ditolak dengan HTTP \`403 Forbidden\` dan dicatat ke \`TraceLog\` (\`DENIED\`).
`,
  },
  {
    fileName: "DESIGN_SYSTEM.md",
    title: "Standar Visual Monokrom + Aksen Oranye",
    scope: ContextScope.CORE,
    version: 2,
    order: 2,
    content: `# Design System

- **Palet Utama:** Monokrom \`#FFFFFF\`, \`#FAFAFA\`, \`#F4F4F5\`, \`#E4E4E7\`, \`#09090B\`.
- **Aksen Oranye:** \`#F97316\` untuk border/indikator aktif, \`#C2410C\` (\`--accent-cta\`) untuk tombol aksi utama agar memenuhi kontras WCAG AA (\`>= 4.5:1\`).
- **Tipografi:** \`Geist\` untuk UI dan \`Geist Mono\` untuk token PAT, versi dokumen, dan referensi \`file:line\`.
- **Hairline Divider:** Garis tipis \`1px solid #E4E4E7\`, tanpa drop-shadow berlebihan.
`,
  },
  {
    fileName: "feature-auth-pat.md",
    title: "Spesifikasi Autentikasi Web & PAT Zero Trust",
    scope: ContextScope.FEATURE,
    version: 1,
    order: 3,
    content: `# Fitur: Autentikasi Web & Manajemen PAT

## Kriteria Verifikasi
- Password di-hash menggunakan \`bcryptjs\` (cost 10); \`passwordHash\` tidak pernah dikembalikan di response JSON.
- Sesi Web memakai cookie \`HttpOnly\` JWT \`hb_session\` (\`SameSite=Lax\`, masa berlaku 7 hari).
- Endpoint \`/api/tokens\` hanya menerima sesi Web (menolak PAT demi *Separation of Auth*).
- Pencabutan PAT langsung membatalkan akses MCP dengan \`401 Unauthorized\`.
`,
  },
] as const;

const DEMO_UI_PAGES = [
  {
    kind: UiPageKind.PAGE,
    title: "Halaman Login",
    path: "/login",
    description: "Preview split-grid autentikasi dengan palet monokrom & hairline divider.",
    status: "REVIEW",
    order: 0,
    htmlContent: `<div class="shell">
  <aside class="aside">
    <div class="brand"><span class="mark">H</span><span>HarnesBoard <em>v2</em></span></div>
    <div>
      <p class="eyebrow">LIVING CONTEXT · AGENTIC HARNESS</p>
      <h1>Kolaborasi tim &amp; AI Agent tanpa context drift.</h1>
      <p class="sub">Kendalikan konsistensi kode lewat Kanban Review Gate, Living Context berversi, dan UI Studio Sandbox.</p>
    </div>
    <p class="mono">Remote MCP · Streamable HTTP · PAT SHA-256</p>
  </aside>
  <main class="main">
    <div class="box">
      <p class="eyebrow dark">AUTENTIKASI</p>
      <h2>Masuk ke Workspace</h2>
      <div class="field"><label>EMAIL</label><div class="input">kresna@ikhlascipta.id</div></div>
      <div class="field"><label>PASSWORD</label><div class="input">••••••••••••</div></div>
      <div class="btn">Masuk ke Workspace</div>
    </div>
  </main>
</div>`,
    cssContent: `body{margin:0;font-family:system-ui,-apple-system,sans-serif;color:#09090b;background:#fff}
.shell{display:grid;grid-template-columns:1.1fr .9fr;min-height:100vh}
.aside{background:#fafafa;border-right:1px solid #e4e4e7;padding:36px;display:flex;flex-direction:column;justify-content:space-between}
.brand{display:flex;align-items:center;gap:10px;font-weight:600}
.mark{width:28px;height:28px;border-radius:6px;background:#09090b;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:13px}
.brand em{font-style:normal;color:#71717a}
.eyebrow{font-family:ui-monospace,monospace;font-size:11px;letter-spacing:.08em;color:#c2410c;margin:0 0 10px}
.eyebrow.dark{color:#71717a}
h1{font-size:26px;line-height:1.2;margin:0 0 12px;letter-spacing:-.02em}
.sub{font-size:13px;color:#52525b;line-height:1.6;margin:0}
.mono{font-family:ui-monospace,monospace;font-size:11px;color:#71717a;margin:0}
.main{display:flex;align-items:center;justify-content:center;padding:36px}
.box{width:100%;max-width:340px}
h2{font-size:20px;margin:0 0 20px}
.field{margin-bottom:14px}
label{display:block;font-size:11px;font-weight:600;color:#52525b;margin-bottom:6px;letter-spacing:.05em}
.input{height:38px;border:1px solid #e4e4e7;border-radius:6px;padding:0 12px;display:flex;align-items:center;font-size:13px;color:#52525b;background:#fff}
.btn{margin-top:18px;height:40px;border-radius:6px;background:#09090b;color:#fff;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:600}`,
  },
  {
    kind: UiPageKind.PAGE,
    title: "Dashboard Proyek",
    path: "/dashboard",
    description: "Preview daftar board kolaborasi tim dengan badge peran OWNER/COLLABORATOR.",
    status: "APPROVED",
    order: 1,
    htmlContent: `<header class="top"><span class="logo"><span class="mark">H</span> HarnesBoard</span><span class="nav"><strong>Boards</strong> · Settings (PAT)</span></header>
<main class="wrap">
  <div class="head">
    <div><p class="eyebrow">WORKSPACE PROYEK</p><h1>Daftar Board (2)</h1></div>
    <div class="cta">+ Buat Board Baru</div>
  </div>
  <div class="grid">
    <div class="card"><span class="badge dark">OWNER</span><h3>Portal Mitra ICT</h3><p>Kolaborasi 4 developer dengan Living Context &amp; Review Gate.</p><div class="foot"><span>6 card · 4 ctx · 3 ui</span><span class="open">Buka</span></div></div>
    <div class="card"><span class="badge">COLLABORATOR</span><h3>Mobile API Gateway</h3><p>Orkestrasi layanan REST dan audit keamanan token PAT.</p><div class="foot"><span>4 card · 3 ctx · 1 ui</span><span class="open">Buka</span></div></div>
  </div>
</main>`,
    cssContent: `body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:#fafafa;color:#09090b}
.top{height:52px;background:#fff;border-bottom:1px solid #e4e4e7;padding:0 24px;display:flex;align-items:center;justify-content:space-between;font-size:13px}
.logo{display:flex;align-items:center;gap:8px;font-weight:600}
.mark{width:24px;height:24px;border-radius:5px;background:#09090b;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:11px}
.nav{color:#71717a}
.nav strong{color:#09090b}
.wrap{padding:28px 24px}
.head{display:flex;align-items:flex-end;justify-content:space-between;margin-bottom:24px}
.eyebrow{font-family:ui-monospace,monospace;font-size:11px;color:#c2410c;margin:0 0 6px}
h1{font-size:22px;margin:0}
.cta{height:38px;padding:0 16px;border-radius:6px;background:#c2410c;color:#fff;font-size:13px;font-weight:600;display:flex;align-items:center}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.card{background:#fff;border:1px solid #e4e4e7;border-radius:8px;padding:20px}
.badge{display:inline-block;padding:2px 8px;border-radius:4px;font-family:ui-monospace,monospace;font-size:10px;border:1px solid #e4e4e7;color:#52525b}
.badge.dark{background:#09090b;color:#fff;border-color:#09090b}
h3{font-size:15px;margin:12px 0 6px}
p{font-size:12px;color:#52525b;line-height:1.5;margin:0}
.foot{margin-top:16px;padding-top:12px;border-top:1px solid #e4e4e7;display:flex;justify-content:space-between;align-items:center;font-family:ui-monospace,monospace;font-size:11px;color:#71717a}
.open{background:#09090b;color:#fff;padding:4px 10px;border-radius:4px;font-family:system-ui,sans-serif;font-weight:500}`,
  },
  {
    kind: UiPageKind.TEMPLATE,
    title: "Komponen Review Gate Card",
    path: "template-review-card",
    description: "Template kartu checklist verifikasi bukti file:line untuk Human Reviewer.",
    status: "APPROVED",
    order: 2,
    htmlContent: `<div class="wrap">
  <div class="card">
    <div class="top"><span class="mono">REVIEW GATE · CONTEXT REPORT</span><span class="pill">CLAIMED</span></div>
    <div class="row"><div><strong>Validasi Zod input &amp; normalisasi email</strong><div class="mono muted">src/lib/validators/auth.ts : L10-L28</div></div><span class="tag ok">VERIFIED</span></div>
    <div class="row warn"><div><strong>Blokir perpindahan AI ke kolom Done</strong><div class="mono muted">src/lib/services/review-gate.ts : L114-L132</div></div><span class="tag rej">PERLU CEK</span></div>
  </div>
</div>`,
    cssContent: `body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:#fafafa;color:#09090b}
.wrap{padding:28px}
.card{max-width:460px;background:#fff;border:1px solid #e4e4e7;border-radius:8px;padding:20px}
.top{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}
.mono{font-family:ui-monospace,monospace;font-size:11px}
.muted{color:#71717a;margin-top:3px}
.pill{padding:2px 8px;border-radius:4px;border:1px solid #e4e4e7;background:#fafafa;font-family:ui-monospace,monospace;font-size:10px}
.row{display:flex;justify-content:space-between;align-items:center;gap:12px;border:1px solid #e4e4e7;border-radius:6px;padding:12px;margin-top:10px;font-size:12px}
.row.warn{border-color:#fdba74;background:#fff7ed}
.tag{padding:4px 8px;border-radius:4px;font-family:ui-monospace,monospace;font-size:10px;font-weight:600;white-space:nowrap}
.tag.ok{background:#09090b;color:#fff}
.tag.rej{background:#c2410c;color:#fff}`,
  },
] as const;

async function main() {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_PROD_SEED !== "true"
  ) {
    throw new Error(
      "Seed demo diblokir di production. Set ALLOW_PROD_SEED=true jika benar-benar disengaja."
    );
  }

  const passwordHash = await bcrypt.hash("harnesboard123", 10);

  const users = await Promise.all(
    TEAM_USERS.map((u) =>
      prisma.user.upsert({
        where: { email: u.email },
        update: {},
        create: {
          email: u.email,
          name: u.name,
          passwordHash,
        },
      })
    )
  );

  const owner = users[0]!;
  const andi = users[1]!;
  const citra = users[3]!;

  let board = await prisma.board.findFirst({
    where: {
      ownerId: owner.id,
      title: "HarnesBoard Demo — PT Ikhlas Cipta Teknologi",
    },
    include: { columns: true },
  });

  if (!board) {
    board = await prisma.board.create({
      data: {
        title: "HarnesBoard Demo — PT Ikhlas Cipta Teknologi",
        description:
          "Studi kasus kolaborasi tim 4 developer dengan Living Context, UI Studio Sandbox, Review Gate, dan Remote MCP.",
        isFavorite: true,
        ownerId: owner.id,
        members: {
          create: users.map((u, idx) => ({
            userId: u.id,
            role: TEAM_USERS[idx]!.role,
          })),
        },
        columns: {
          create: DEFAULT_COLUMNS.map((col) => ({
            title: col.title,
            order: col.order,
            colorCode: col.colorCode,
          })),
        },
      },
      include: { columns: true },
    });
    console.log(`Created demo board "${board.title}" (${board.id}).`);
  } else {
    console.log(`Using existing demo board "${board.title}" (${board.id}).`);
  }

  const colByTitle = new Map(board.columns.map((c) => [c.title, c]));
  const backlogCol = colByTitle.get("Backlog")!;
  const todoCol = colByTitle.get("To Do")!;
  const inProgressCol = colByTitle.get("In Progress")!;
  const reviewCol = colByTitle.get("Review")!;
  const doneCol = colByTitle.get("Done")!;

  async function ensureCard(data: {
    columnId: string;
    title: string;
    description: string;
    priority: Priority;
    tags: string[];
    order: number;
    reportStatus?: ReportStatus;
    reportItems?: Array<{
      id: string;
      rule: string;
      file: string;
      lines: string;
      status: "CLAIMED" | "VERIFIED" | "REJECTED";
      note?: string;
    }>;
    revisionCount?: number;
  }) {
    const existing = await prisma.card.findFirst({
      where: {
        title: data.title,
        column: { boardId: board!.id },
      },
    });
    if (existing) return existing;

    return prisma.card.create({
      data: {
        columnId: data.columnId,
        title: data.title,
        description: data.description,
        priority: data.priority,
        tags: data.tags,
        order: data.order,
        reportStatus: data.reportStatus ?? ReportStatus.NONE,
        reportItems: data.reportItems ?? [],
        revisionCount: data.revisionCount ?? 0,
      },
    });
  }

  // 1. Seed Kanban Cards across all 5 columns
  await ensureCard({
    columnId: backlogCol.id,
    title: "Integrasi Export Laporan Audit Trace Log (CSV/PDF)",
    description:
      "Menambahkan tombol unduh laporan metrik kepatuhan konteks (Context Adherence Score & riwayat revisi) untuk evaluasi berkala tim.",
    priority: Priority.LOW,
    tags: ["trace-log", "reporting"],
    order: 0,
  });

  await ensureCard({
    columnId: todoCol.id,
    title: "Inisialisasi Living Context & UI Preview Pertama",
    description:
      "Dorong dokumen spesifikasi ke docs/context/ menggunakan harness sync --push dan buat preview pertama di UI Studio.",
    priority: Priority.HIGH,
    tags: ["onboarding", "living-context"],
    order: 0,
  });

  const pinTodoCard = await ensureCard({
    columnId: todoCol.id,
    title: "[UI Pin] Perjelas kontras tombol CTA & label di /login",
    description:
      "Otomatis dibuat dari Pin Revisi UI Studio pada halaman /login. Pastikan tombol CTA utama dan eyebrow memenuhi rasio kontras WCAG AA.",
    priority: Priority.HIGH,
    tags: ["ui-studio", "accessibility"],
    order: 1,
  });

  const inProgressCard = await ensureCard({
    columnId: inProgressCol.id,
    title: "Implementasi Rate Limiter Endpoint Remote MCP (/api/mcp)",
    description:
      "Batasi burst request per PAT pada endpoint Streamable HTTP /api/mcp agar mencegah penyalahgunaan token dan menjaga latensi server.",
    priority: Priority.MEDIUM,
    tags: ["security", "mcp", "backend"],
    order: 0,
  });

  const reviewCard = await ensureCard({
    columnId: reviewCol.id,
    title: "Validasi Review Gate & Checklist Bukti file:line",
    description:
      "Menegakkan aturan Review Gate pada backend: kartu wajib memiliki Context Report sebelum masuk Review, AI dilarang auto-Done, dan pin UI OPEN memblokir perpindahan ke Done.",
    priority: Priority.URGENT,
    tags: ["review-gate", "api", "core"],
    order: 0,
    reportStatus: ReportStatus.CLAIMED,
    revisionCount: 1,
    reportItems: [
      {
        id: "rg-1",
        rule: "Tolak perpindahan ke Review (422) jika reportStatus NONE atau REJECTED",
        file: "web/src/lib/services/review-gate.ts",
        lines: "L102-L120",
        status: "CLAIMED",
      },
      {
        id: "rg-2",
        rule: "Tolak aktor AI memindahkan kartu ke kolom Done (Separation of Duties)",
        file: "web/src/lib/services/review-gate.ts",
        lines: "L122-L138",
        status: "CLAIMED",
      },
      {
        id: "rg-3",
        rule: "Blokir perpindahan ke Done (422) selama masih ada UI Annotation berstatus OPEN",
        file: "web/src/lib/services/review-gate.ts",
        lines: "L140-L158",
        status: "CLAIMED",
      },
    ],
  });

  const doneCard = await ensureCard({
    columnId: doneCol.id,
    title: "Setup Autentikasi JWT hb_session & PAT SHA-256 Zero Trust",
    description:
      "Implementasi registrasi/login bcryptjs, cookie HttpOnly hb_session, pembuatan PAT hb_pat_... dengan penyimpanan hash SHA-256, dan pencabutan instan.",
    priority: Priority.HIGH,
    tags: ["auth", "security", "pat"],
    order: 0,
    reportStatus: ReportStatus.VERIFIED,
    revisionCount: 0,
    reportItems: [
      {
        id: "auth-1",
        rule: "Hash PAT dengan SHA-256 dan tampilkan rawToken hanya 1x saat pembuatan",
        file: "web/src/lib/auth/pat.ts",
        lines: "L14-L42",
        status: "VERIFIED",
      },
      {
        id: "auth-2",
        rule: "Separation of Auth: /api/tokens hanya menerima cookie hb_session (menolak PAT)",
        file: "web/src/app/api/tokens/route.ts",
        lines: "L12-L24",
        status: "VERIFIED",
      },
    ],
  });

  // 2. Seed Comments (only if card has 0 comments)
  const reviewCommentsCount = await prisma.comment.count({
    where: { cardId: reviewCard.id },
  });
  if (reviewCommentsCount === 0) {
    await prisma.comment.createMany({
      data: [
        {
          cardId: reviewCard.id,
          userId: null,
          authorName: "Antigravity MCP",
          isAiGenerated: true,
          content:
            "Implementasi Review Gate selesai mengikuti ARCHITECTURE.md v3. Unit & integration test (6/6) lulus. Context Report berisi 3 bukti file:line telah dikirim untuk verifikasi Human Reviewer.",
        },
        {
          cardId: reviewCard.id,
          userId: andi.id,
          authorName: andi.name,
          isAiGenerated: false,
          content:
            "Sudah saya cek sekilas logika 422-nya. Tinggal verifikasi checklist baris L140-L158 sebelum dipindahkan ke Done.",
        },
      ],
    });
  }

  const inProgressCommentsCount = await prisma.comment.count({
    where: { cardId: inProgressCard.id },
  });
  if (inProgressCommentsCount === 0) {
    await prisma.comment.createMany({
      data: [
        {
          cardId: inProgressCard.id,
          userId: null,
          authorName: "Cursor MCP Agent",
          isAiGenerated: true,
          content:
            "Telah menarik ARCHITECTURE.md (v3) dan SECURITY.md. Sedang menyusun sliding-window limiter di middleware /api/mcp.",
        },
      ],
    });
  }

  const doneCommentsCount = await prisma.comment.count({
    where: { cardId: doneCard.id },
  });
  if (doneCommentsCount === 0) {
    await prisma.comment.createMany({
      data: [
        {
          cardId: doneCard.id,
          userId: owner.id,
          authorName: owner.name,
          isAiGenerated: false,
          content:
            "Seluruh 11 skenario E2E auth-pat lulus 100% dan tidak ada passwordHash/rawToken yang bocor. Disetujui masuk Done.",
        },
      ],
    });
  }

  // 3. Seed Living Context Docs (upsert by boardId + fileName)
  for (const doc of DEMO_CONTEXT_DOCS) {
    await prisma.contextDoc.upsert({
      where: {
        boardId_fileName: {
          boardId: board.id,
          fileName: doc.fileName,
        },
      },
      update: {},
      create: {
        boardId: board.id,
        fileName: doc.fileName,
        title: doc.title,
        scope: doc.scope,
        content: doc.content,
        version: doc.version,
        order: doc.order,
      },
    });
  }

  // 4. Seed UI Studio Pages & Annotations (upsert by boardId + path)
  const seededPages = new Map<string, string>();
  for (const page of DEMO_UI_PAGES) {
    const upserted = await prisma.uiPage.upsert({
      where: {
        boardId_path: {
          boardId: board.id,
          path: page.path,
        },
      },
      update: {},
      create: {
        boardId: board.id,
        kind: page.kind,
        title: page.title,
        path: page.path,
        description: page.description,
        status: page.status,
        htmlContent: page.htmlContent,
        cssContent: page.cssContent,
        order: page.order,
      },
    });
    seededPages.set(page.path, upserted.id);
  }

  const loginPageId = seededPages.get("/login");
  if (loginPageId) {
    const existingPins = await prisma.uiAnnotation.count({
      where: { pageId: loginPageId },
    });
    if (existingPins === 0) {
      await prisma.uiAnnotation.createMany({
        data: [
          {
            pageId: loginPageId,
            authorId: citra.id,
            cardId: pinTodoCard.id,
            posX: 54.0,
            posY: 54.0,
            width: 38.0,
            height: 18.0,
            comment:
              "Pastikan kontras tombol CTA utama dan label input memenuhi standar WCAG AA (>= 4.5:1).",
            status: PinStatus.OPEN,
          },
          {
            pageId: loginPageId,
            authorId: owner.id,
            cardId: doneCard.id,
            posX: 5.0,
            posY: 28.0,
            width: 40.0,
            height: 26.0,
            comment:
              "Tambahkan ringkasan Remote MCP & PAT SHA-256 pada footer panel kiri.",
            status: PinStatus.RESOLVED,
          },
        ],
      });
    }
  }

  // 5. Seed Trace Logs (idempotent check via demo marker action)
  const existingDemoTrace = await prisma.traceLog.findFirst({
    where: {
      boardId: board.id,
      action: "verify_context_report (VERIFIED)",
    },
  });
  if (!existingDemoTrace) {
    const now = Date.now();
    const minsAgo = (m: number) => new Date(now - m * 60_000);

    await prisma.traceLog.createMany({
      data: [
        {
          boardId: board.id,
          cardId: doneCard.id,
          actorType: ActorType.AI,
          actorName: "Antigravity MCP",
          category: TraceCategory.CONTEXT_PULL,
          action: "pull_context_doc: PRD.md (v2)",
          status: "SUCCESS",
          createdAt: minsAgo(180),
        },
        {
          boardId: board.id,
          cardId: doneCard.id,
          actorType: ActorType.AI,
          actorName: "Antigravity MCP",
          category: TraceCategory.CONTEXT_PULL,
          action: "pull_context_doc: feature-auth-pat.md (v1)",
          status: "SUCCESS",
          createdAt: minsAgo(172),
        },
        {
          boardId: board.id,
          cardId: doneCard.id,
          actorType: ActorType.AI,
          actorName: "Antigravity MCP",
          category: TraceCategory.MCP_CALL,
          action: "submit_context_report",
          status: "SUCCESS",
          createdAt: minsAgo(140),
        },
        {
          boardId: board.id,
          cardId: doneCard.id,
          actorType: ActorType.HUMAN,
          actorName: owner.name,
          category: TraceCategory.CONTEXT_REPORT,
          action: "verify_context_report (VERIFIED)",
          status: "VERIFIED",
          score: 100,
          retryCount: 0,
          createdAt: minsAgo(125),
        },
        {
          boardId: board.id,
          cardId: null,
          actorType: ActorType.AI,
          actorName: "Unknown External PAT",
          category: TraceCategory.MCP_CALL,
          action: "get_board (non-member RBAC check)",
          status: "DENIED",
          createdAt: minsAgo(95),
        },
        {
          boardId: board.id,
          cardId: reviewCard.id,
          actorType: ActorType.AI,
          actorName: "Antigravity MCP",
          category: TraceCategory.CONTEXT_PULL,
          action: "pull_context_doc: ARCHITECTURE.md (v3)",
          status: "SUCCESS",
          createdAt: minsAgo(75),
        },
        {
          boardId: board.id,
          cardId: reviewCard.id,
          actorType: ActorType.HUMAN,
          actorName: andi.name,
          category: TraceCategory.CONTEXT_REPORT,
          action: "verify_context_report (REJECTED — minta cek pin OPEN)",
          status: "REJECTED",
          score: 66.7,
          retryCount: 1,
          createdAt: minsAgo(50),
        },
        {
          boardId: board.id,
          cardId: pinTodoCard.id,
          actorType: ActorType.HUMAN,
          actorName: citra.name,
          category: TraceCategory.UI_PIN,
          action: "create_ui_pin: /login (74.5%, 66.0%) → To Do",
          status: "OPEN",
          createdAt: minsAgo(32),
        },
        {
          boardId: board.id,
          cardId: doneCard.id,
          actorType: ActorType.AI,
          actorName: "Antigravity MCP",
          category: TraceCategory.UI_PIN,
          action: "resolve_ui_pin: /login (22.0%, 42.0%)",
          status: "RESOLVED",
          createdAt: minsAgo(20),
        },
        {
          boardId: board.id,
          cardId: reviewCard.id,
          actorType: ActorType.AI,
          actorName: "Antigravity MCP",
          category: TraceCategory.MCP_CALL,
          action: "move_card → Review (3/3 bukti dilampirkan)",
          status: "SUCCESS",
          createdAt: minsAgo(8),
        },
      ],
    });
  }

  const [cardCount, docCount, pageCount, pinCount, traceCount] =
    await Promise.all([
      prisma.card.count({ where: { column: { boardId: board.id } } }),
      prisma.contextDoc.count({ where: { boardId: board.id } }),
      prisma.uiPage.count({ where: { boardId: board.id } }),
      prisma.uiAnnotation.count({ where: { page: { boardId: board.id } } }),
      prisma.traceLog.count({ where: { boardId: board.id } }),
    ]);

  console.log(
    `Demo board ready (${board.id}): ${cardCount} cards, ${docCount} context docs, ${pageCount} UI pages, ${pinCount} UI pins, ${traceCount} trace logs.`
  );
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
