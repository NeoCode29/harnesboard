# Desain Database — HarnesBoard v2

> **Status:** Draft v1 (Menunggu Review)  
> **DBMS & ORM:** PostgreSQL 16 + Prisma ORM 6  
> **Referensi Asal:** Penyederhanaan dari `project/v1/neokanban/prisma/schema.prisma` (17 model → **11 model inti**)

---

## 1. Perbandingan dengan Skema NeoKanban v1

HarnesBoard v2 mempertahankan pola inti yang terbukti solid di NeoKanban v1 (autentikasi JWT + PAT SHA-256, `BoardMember`, `Column`–`Card`–`Comment`, dan `UiAnnotation`), namun memangkas redundansi:

| Perubahan dari NeoKanban v1 | Alasan di HarnesBoard v2 |
| :--- | :--- |
| `ProjectContext` + `ContextDocument` → **`ContextDoc`** | Disatukan ke 1 model untuk 1 folder datar `docs/context/`, ditambah `scope` (`CORE` \| `FEATURE`) dan `version` otomatis. |
| `UiPage` + `UiComponent` → **`UiPage`** | Disatukan ke 1 model dengan penanda `kind` (`PAGE` \| `TEMPLATE`) karena formatnya sama-sama HTML + CSS statis. |
| `Skill`, `SkillFile`, `BoardSkill` → **Dihapus** | AI Skill dikelola secara lokal di Harness (`.agents/skills/` — Opsi A) agar database tetap ramping. |
| `CardAssignee` & `ChecklistItem` → **Disederhanakan** | Fokus ke `Card` + **`reportStatus`**, **`reportItems`** (JSON checklist bukti), dan **`revisionCount`** untuk *Review Gate*. |
| *(Baru)* **`TraceLog`** | Mencatat otomatis `MCP_CALL`, `CONTEXT_PULL`, `UI_PIN`, dan `CONTEXT_REPORT` untuk audit dan evaluasi A/B Testing. |

---

## 2. Daftar 11 Model Inti & Relasinya

```text
User ──┬──< PersonalAccessToken
       ├──< Board (owner)
       ├──< BoardMember >── Board
       ├──< Comment
       └──< UiAnnotation

Board ─┬──< Column (5 tetap) ──< Card ──┬──< Comment
       │                                ├──< UiAnnotation
       │                                └──< TraceLog
       ├──< ContextDoc (flat + version)
       ├──< UiPage (PAGE | TEMPLATE) ───< UiAnnotation
       └──< TraceLog
```

---

## 3. Spesifikasi Lengkap `prisma/schema.prisma`

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

enum Priority {
  LOW
  MEDIUM
  HIGH
  URGENT
}

enum BoardRole {
  OWNER
  COLLABORATOR
}

enum ReportStatus {
  NONE
  CLAIMED
  VERIFIED
  REJECTED
}

enum ContextScope {
  CORE
  FEATURE
}

enum UiPageKind {
  PAGE
  TEMPLATE
}

enum PinStatus {
  OPEN
  RESOLVED
}

enum ActorType {
  AI
  HUMAN
}

enum TraceCategory {
  MCP_CALL
  CONTEXT_PULL
  UI_PIN
  CONTEXT_REPORT
}

model User {
  id            String                @id @default(cuid())
  email         String                @unique
  name          String
  passwordHash  String
  avatarUrl     String?
  createdAt     DateTime              @default(now())
  updatedAt     DateTime              @updatedAt
  boards        Board[]               @relation("BoardOwner")
  memberBoards  BoardMember[]
  tokens        PersonalAccessToken[]
  comments      Comment[]
  uiAnnotations UiAnnotation[]
}

model PersonalAccessToken {
  id         String    @id @default(cuid())
  name       String    // e.g. "Cursor IDE", "Antigravity MCP"
  tokenHash  String    @unique
  tokenHint  String    // e.g. "hb_pat_a1b2...ef90"
  userId     String
  user       User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  lastUsedAt DateTime?
  createdAt  DateTime  @default(now())

  @@index([userId])
}

model Board {
  id          String        @id @default(cuid())
  title       String
  description String?
  isFavorite  Boolean       @default(false)
  ownerId     String
  owner       User          @relation("BoardOwner", fields: [ownerId], references: [id], onDelete: Cascade)
  members     BoardMember[]
  columns     Column[]
  contextDocs ContextDoc[]
  uiPages     UiPage[]
  traceLogs   TraceLog[]
  createdAt   DateTime      @default(now())
  updatedAt   DateTime      @updatedAt

  @@index([ownerId])
}

model BoardMember {
  id        String    @id @default(cuid())
  boardId   String
  board     Board     @relation(fields: [boardId], references: [id], onDelete: Cascade)
  userId    String
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  role      BoardRole @default(COLLABORATOR)
  createdAt DateTime  @default(now())

  @@unique([boardId, userId])
  @@index([boardId])
  @@index([userId])
}

model Column {
  id        String   @id @default(cuid())
  boardId   String
  board     Board    @relation(fields: [boardId], references: [id], onDelete: Cascade)
  title     String   // 5 kolom tetap: Backlog, To Do, In Progress, Review, Done
  order     Int      @default(0)
  colorCode String   @default("#64748b")
  cards     Card[]
  createdAt DateTime @default(now())

  @@unique([boardId, title])
  @@index([boardId])
}

model Card {
  id            String         @id @default(cuid())
  columnId      String
  column        Column         @relation(fields: [columnId], references: [id], onDelete: Cascade)
  title         String
  description   String         @default("")
  order         Int            @default(0)
  priority      Priority       @default(MEDIUM)
  tags          String[]       @default([])
  reportStatus  ReportStatus   @default(NONE)
  reportItems   Json           @default("[]") // [{ id, rule, file, lines, status: "CLAIMED"|"VERIFIED"|"REJECTED", note? }]
  revisionCount Int            @default(0)
  comments      Comment[]
  uiAnnotations UiAnnotation[]
  traceLogs     TraceLog[]
  createdAt     DateTime       @default(now())
  updatedAt     DateTime       @updatedAt

  @@index([columnId])
}

model Comment {
  id            String   @id @default(cuid())
  cardId        String
  card          Card     @relation(fields: [cardId], references: [id], onDelete: Cascade)
  userId        String?
  user          User?    @relation(fields: [userId], references: [id], onDelete: SetNull)
  authorName    String
  isAiGenerated Boolean  @default(false)
  content       String   @db.Text
  createdAt     DateTime @default(now())

  @@index([cardId])
}

model ContextDoc {
  id        String       @id @default(cuid())
  boardId   String
  board     Board        @relation(fields: [boardId], references: [id], onDelete: Cascade)
  fileName  String       // 1 folder datar: INDEX.md, ARCHITECTURE.md, feature-*.md
  title     String
  scope     ContextScope @default(CORE)
  content   String       @db.Text @default("")
  version   Int          @default(1)
  order     Int          @default(0)
  createdAt DateTime     @default(now())
  updatedAt DateTime     @updatedAt

  @@unique([boardId, fileName])
  @@index([boardId])
}

model UiPage {
  id          String         @id @default(cuid())
  boardId     String
  board       Board          @relation(fields: [boardId], references: [id], onDelete: Cascade)
  kind        UiPageKind     @default(PAGE) // PAGE atau TEMPLATE
  title       String
  path        String         // e.g. "/login" atau "template-kanban-card"
  description String?        @db.Text
  status      String         @default("DRAFT") // DRAFT | APPROVED
  htmlContent String         @db.Text
  cssContent  String         @db.Text @default("")
  order       Int            @default(0)
  annotations UiAnnotation[]
  createdAt   DateTime       @default(now())
  updatedAt   DateTime       @updatedAt

  @@unique([boardId, path])
  @@index([boardId])
}

model UiAnnotation {
  id        String    @id @default(cuid())
  pageId    String
  page      UiPage    @relation(fields: [pageId], references: [id], onDelete: Cascade)
  authorId  String
  author    User      @relation(fields: [authorId], references: [id], onDelete: Cascade)
  cardId    String?   // Otomatis terhubung ke kartu di kolom "To Do" saat pin dibuat
  card      Card?     @relation(fields: [cardId], references: [id], onDelete: SetNull)
  posX      Float
  posY      Float
  comment   String    @db.Text
  status    PinStatus @default(OPEN)
  createdAt DateTime  @default(now())
  updatedAt DateTime  @updatedAt

  @@index([pageId])
  @@index([cardId])
  @@index([authorId])
}

model TraceLog {
  id         String        @id @default(cuid())
  boardId    String
  board      Board         @relation(fields: [boardId], references: [id], onDelete: Cascade)
  cardId     String?
  card       Card?         @relation(fields: [cardId], references: [id], onDelete: SetNull)
  actorType  ActorType
  actorName  String
  category   TraceCategory
  action     String
  status     String        // SUCCESS | DENIED | OUTDATED | OPEN | RESOLVED | CLAIMED | VERIFIED | REJECTED
  score      Float?
  retryCount Int?
  metadata   Json?
  createdAt  DateTime      @default(now())

  @@index([boardId, createdAt])
  @@index([cardId])
  @@index([category])
}
```

---

## 4. Aturan Integritas Data Penting

1. **Inisialisasi Board:** Saat `Board` dibuat, sistem membuat **5 `Column` tetap** (`Backlog`, `To Do`, `In Progress`, `Review`, `Done`) dan membiarkan `ContextDoc` **kosong**.
2. **Struktur `Card.reportItems`:** Array JSON berisi objek `{ id, rule, file, lines, status, note? }` agar reviewer di kolom `Review` dapat mencentang/menolak setiap poin secara independen.
3. **Auto-Link Pin ke `To Do`:** Saat `UiAnnotation` baru dibuat di UI Studio tanpa `cardId`, backend otomatis membuat `Card` di kolom `To Do` pada board tersebut dan menautkan `cardId`-nya.
4. **Unique `UiPage` per Path:** `@@unique([boardId, path])` memudahkan `push_ui_page` dan `harness sync --ui` melakukan *upsert* secara idempoten.
