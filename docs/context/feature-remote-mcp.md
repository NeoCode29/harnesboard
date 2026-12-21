# Feature Context: Remote MCP Server (`/api/mcp`) (`feature-remote-mcp`)

> **Scope:** `FEATURE` | **Endpoint:** `POST /api/mcp` (*Streamable HTTP*)  
> **Referensi Inti:** `ARCHITECTURE.md`, `API.md`, `SECURITY.md`, `BEHAVIOR.md`

---

## 1. Tujuan Fitur
Menjalankan **Remote MCP Server** langsung di dalam aplikasi Web HarnesBoard v2 sehingga AI Agent di berbagai IDE (Cursor, Claude Code, Antigravity) dapat mengakses papan Kanban, Living Context, UI Studio, dan *Context Report* hanya dengan URL `/api/mcp` dan *Bearer* PAT — tanpa perlu menginstal server MCP lokal maupun mengekspos kredensial PostgreSQL.

## 2. Teknologi & Daftar 14 Core Tools
- **SDK & Validasi:** `@modelcontextprotocol/sdk` (*Streamable HTTP Transport*) + `zod`
- **Service Bersama:** Memanggil modul bisnis di `web/src/lib/` (sama persis dengan REST API agar aturan *Review Gate* dan logging tidak terduplikasi).
- **14 Core Tools:**
  1. Kanban (5): `list_boards`, `get_board`, `get_card`, `create_card`, `move_card`
  2. Living Context (3): `list_context_docs`, `pull_context_doc`, `push_context_doc`
  3. UI Studio (3): `list_ui_pages`, `push_ui_page`, `resolve_ui_pin`
  4. Report & Comment (2): `submit_context_report`, `add_card_comment`
  5. Harness Bootstrap & Upgrade (1): `get_harness_bundle` (`mode: "init" | "upgrade"`, checksum SHA-256 & *managed-block* merge agar tidak menimpa edit lokal)

## 3. Alur & Aturan Bisnis (Acceptance Criteria)
1. **Autentikasi Wajib di Setiap Request:**
   - Membaca header `Authorization: Bearer hb_pat_...`.
   - Hash SHA-256 dicocokkan ke `PersonalAccessToken.tokenHash`. Jika tidak ada/salah → `401 Unauthorized`.
2. **Otorisasi Per Board/Resource:**
   - Untuk setiap tool yang menerima `boardId`, `cardId`, atau `pinId`, server menyelesaikan `boardId` dan memverifikasi keanggotaan `userId` pada board tersebut.
   - Jika bukan anggota → catat `TraceLog` (`MCP_CALL` / `DENIED`, `actorType: AI`) dan kembalikan error `403 Forbidden`.
3. **Pencatatan Otomatis:**
   - Setiap eksekusi tool yang berhasil dicatat ke `TraceLog` (`MCP_CALL` / `SUCCESS`, `action: toolName`, `actorType: AI`).
4. **Penegakan *Never Auto-Done* & *Separation of Duties*:**
   - `move_card` menolak `targetColumn === 'Done'` secara mutlak.
   - Tidak ada tool untuk mengubah status laporan menjadi `VERIFIED` / `REJECTED`.

## 4. Keamanan & Trace Log
- Validasi seluruh argumen tool dengan Zod; kembalikan pesan error terstruktur tanpa stack trace internal.
- Memperbarui `PersonalAccessToken.lastUsedAt` pada setiap koneksi sukses.

## 5. Skenario Uji Wajib
- [ ] Koneksi `/api/mcp` tanpa header / PAT salah → `401`.
- [ ] PAT valid non-member memanggil `get_board` → `403` dan tercatat `MCP_CALL` / `DENIED`.
- [ ] PAT valid member menjalankan 14 tool inti → `200` dan tercatat `MCP_CALL` / `SUCCESS`.
- [ ] `get_harness_bundle` (`init` & `upgrade`) mendeteksi `UPDATE`, `MERGE_MANAGED_BLOCK`, `PRESERVE`, dan `CONFLICT` berbasis checksum SHA-256.
- [ ] `move_card` ke `Done` via MCP → ditolak `422`.
