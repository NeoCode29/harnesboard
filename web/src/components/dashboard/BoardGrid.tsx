"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BoardSettingsModal } from "@/components/boards/BoardSettingsModal";

export interface DashboardBoardItem {
  id: string;
  title: string;
  description: string | null;
  isFavorite: boolean;
  role: "OWNER" | "COLLABORATOR";
  members: Array<{
    userId: string;
    role: "OWNER" | "COLLABORATOR";
    name: string;
    email: string;
  }>;
  totalCards: number;
  contextDocCount: number;
  uiPageCount: number;
  updatedAt: string;
}

interface BoardGridProps {
  initialBoards: DashboardBoardItem[];
}

export function BoardGrid({ initialBoards }: BoardGridProps) {
  const router = useRouter();
  const [boards, setBoards] = useState<DashboardBoardItem[]>(initialBoards);
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [membersBoard, setMembersBoard] = useState<DashboardBoardItem | null>(
    null
  );
  const [settingsBoard, setSettingsBoard] =
    useState<DashboardBoardItem | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [memberError, setMemberError] = useState<string | null>(null);
  const [memberLoading, setMemberLoading] = useState(false);

  useEffect(() => {
    if (!createOpen && !membersBoard) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (createOpen && !submitting) {
        setCreateOpen(false);
      }
      if (membersBoard && !memberLoading) {
        setMembersBoard(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [createOpen, submitting, membersBoard, memberLoading]);

  async function handleCreateBoard(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/boards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description: description.trim() || undefined,
        }),
      });

      const body = (await res.json()) as {
        data?: { board: { id: string } };
        error?: string;
      };

      if (!res.ok || !body.data) {
        setError(body.error ?? "Gagal membuat board baru.");
        return;
      }

      setCreateOpen(false);
      setTitle("");
      setDescription("");
      router.push(`/boards/${body.data.board.id}`);
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleFavorite(board: DashboardBoardItem) {
    if (board.role !== "OWNER") return;
    const prevFav = board.isFavorite;
    const nextFav = !prevFav;
    setBoards((prev) =>
      prev.map((b) => (b.id === board.id ? { ...b, isFavorite: nextFav } : b))
    );
    try {
      const res = await fetch(`/api/boards/${board.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isFavorite: nextFav }),
      });
      if (!res.ok) {
        setBoards((prev) =>
          prev.map((b) =>
            b.id === board.id ? { ...b, isFavorite: prevFav } : b
          )
        );
      }
    } catch {
      setBoards((prev) =>
        prev.map((b) => (b.id === board.id ? { ...b, isFavorite: prevFav } : b))
      );
    }
  }

  async function handleInvite(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!membersBoard) return;
    setMemberError(null);
    setMemberLoading(true);

    try {
      const res = await fetch(`/api/boards/${membersBoard.id}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: inviteEmail }),
      });

      const body = (await res.json()) as {
        data?: {
          member: {
            userId: string;
            role: "OWNER" | "COLLABORATOR";
            name: string;
            email: string;
          };
        };
        error?: string;
      };

      if (!res.ok || !body.data) {
        setMemberError(body.error ?? "Gagal mengundang kolaborator.");
        return;
      }

      const newMember = body.data.member;
      setBoards((prev) =>
        prev.map((b) =>
          b.id === membersBoard.id
            ? { ...b, members: [...b.members, newMember] }
            : b
        )
      );
      setMembersBoard((prev) =>
        prev ? { ...prev, members: [...prev.members, newMember] } : null
      );
      setInviteEmail("");
    } catch {
      setMemberError("Tidak dapat terhubung ke server.");
    } finally {
      setMemberLoading(false);
    }
  }

  async function handleRemoveMember(userId: string) {
    if (!membersBoard) return;
    setMemberError(null);
    setMemberLoading(true);

    try {
      const res = await fetch(
        `/api/boards/${membersBoard.id}/members/${userId}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        setMemberError(body.error ?? "Gagal menghapus anggota.");
        return;
      }

      setBoards((prev) =>
        prev.map((b) =>
          b.id === membersBoard.id
            ? { ...b, members: b.members.filter((m) => m.userId !== userId) }
            : b
        )
      );
      setMembersBoard((prev) =>
        prev
          ? { ...prev, members: prev.members.filter((m) => m.userId !== userId) }
          : null
      );
    } finally {
      setMemberLoading(false);
    }
  }

  return (
    <div>
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-[var(--accent-ink)]">
            Workspace Proyek
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">
            Daftar Board ({boards.length})
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Kelola papan Kanban, Living Context, UI Studio, dan Trace Log bersama tim &amp; AI Agent.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex h-10 shrink-0 items-center justify-center rounded-md bg-[var(--accent-cta)] px-5 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-cta-hover)]"
        >
          + Buat Board Baru
        </button>
      </div>

      {boards.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--hairline-strong)] bg-[var(--bg-canvas)] px-6 py-16 text-center">
          <h2 className="text-base font-semibold">Belum ada board</h2>
          <p className="mt-1.5 max-w-sm text-sm text-[var(--ink-secondary)]">
            Buat board pertama Anda. Sistem akan menginisialisasi 5 kolom tetap (Backlog → Done) dan Living Context kosong.
          </p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="mt-5 inline-flex h-10 items-center rounded-md bg-[var(--accent-cta)] px-5 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-cta-hover)]"
          >
            + Buat Board Pertama
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {boards.map((board) => (
            <article
              key={board.id}
              className="flex flex-col justify-between rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-6 transition-colors hover:border-[var(--hairline-strong)]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded px-2 py-0.5 font-mono text-[11px] font-medium ${
                      board.role === "OWNER"
                        ? "bg-[var(--ink-primary)] text-white"
                        : "border border-[var(--hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
                    }`}
                  >
                    {board.role}
                  </span>
                  {board.role === "OWNER" && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setSettingsBoard(board)}
                        title="Edit atau hapus board"
                        aria-label={`Edit atau hapus board ${board.title}`}
                        className="inline-flex h-8 items-center justify-center rounded-md px-2 text-xs font-medium text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                      >
                        Atur
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleFavorite(board)}
                        title={
                          board.isFavorite
                            ? "Hapus dari favorit"
                            : "Tandai favorit"
                        }
                        aria-label={
                          board.isFavorite
                            ? "Hapus dari favorit"
                            : "Tandai favorit"
                        }
                        aria-pressed={board.isFavorite}
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-md text-base transition-colors hover:bg-[var(--bg-subtle)] ${
                          board.isFavorite
                            ? "text-[var(--accent)]"
                            : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                        }`}
                      >
                        {board.isFavorite ? "★" : "☆"}
                      </button>
                    </div>
                  )}
                </div>

                <Link href={`/boards/${board.id}`} className="mt-3 block">
                  <h2 className="text-base font-semibold tracking-tight hover:text-[var(--accent)]">
                    {board.title}
                  </h2>
                </Link>
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  {board.description ?? "Tidak ada deskripsi singkat."}
                </p>
              </div>

              <div className="mt-6 flex items-center justify-between gap-2 border-t border-[var(--hairline)] pt-4 text-xs text-[var(--ink-muted)]">
                <span className="truncate font-mono">
                  {board.totalCards} card · {board.contextDocCount} ctx · {board.uiPageCount} ui
                </span>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMembersBoard(board);
                      setMemberError(null);
                    }}
                    className="inline-flex h-8 items-center justify-center rounded-md border border-[var(--hairline)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                  >
                    {board.members.length} Member
                  </button>
                  <Link
                    href={`/boards/${board.id}`}
                    className="inline-flex h-8 items-center justify-center rounded-md bg-[var(--ink-primary)] px-3 text-xs font-medium text-white transition-colors hover:bg-zinc-800"
                  >
                    Buka
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create Board Modal */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-board-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) {
              setCreateOpen(false);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-md rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)]">
            <div className="flex items-center justify-between border-b border-[var(--hairline)] px-6 py-4">
              <h3 id="create-board-title" className="text-base font-semibold">
                Buat Board Baru
              </h3>
              <button
                type="button"
                aria-label="Tutup dialog"
                onClick={() => setCreateOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-sm text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateBoard} className="flex flex-col gap-4 px-6 py-5">
              {error && (
                <div
                  role="alert"
                  className="rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2 text-xs text-[var(--accent-ink)]"
                >
                  {error}
                </div>
              )}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="create-board-name"
                  className="text-xs font-medium uppercase tracking-wider text-[var(--ink-secondary)]"
                >
                  Nama Board
                </label>
                <input
                  id="create-board-name"
                  type="text"
                  required
                  minLength={2}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Aplikasi Inventory Mitra"
                  className="h-10 rounded-md border border-[var(--hairline)] px-3 text-sm outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="create-board-desc"
                  className="text-xs font-medium uppercase tracking-wider text-[var(--ink-secondary)]"
                >
                  Deskripsi Singkat (Opsional)
                </label>
                <textarea
                  id="create-board-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Kolaborasi tim developer dengan Remote MCP & Review Gate."
                  className="rounded-md border border-[var(--hairline)] p-3 text-sm outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div className="rounded-md border border-[var(--hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs text-[var(--ink-secondary)]">
                <strong>Inisialisasi Otomatis:</strong> 5 kolom tetap (<span className="font-mono">Backlog → Done</span>) dan <em>Living Context</em> kosong.
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setCreateOpen(false)}
                  className="inline-flex h-10 items-center rounded-md border border-[var(--hairline)] px-4 text-sm font-medium transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-10 items-center rounded-md bg-[var(--accent-cta)] px-4 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-cta-hover)] disabled:opacity-50"
                >
                  {submitting ? "Membuat..." : "Buat Board"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Members RBAC Modal */}
      {membersBoard && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="members-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !memberLoading) {
              setMembersBoard(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-md rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)]">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--hairline)] px-6 py-4">
              <div className="min-w-0">
                <h3 id="members-modal-title" className="text-base font-semibold">
                  Anggota Board
                </h3>
                <p className="truncate text-xs text-[var(--ink-muted)]">
                  {membersBoard.title}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup dialog"
                onClick={() => setMembersBoard(null)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-sm text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
              >
                ✕
              </button>
            </div>
            <div className="flex flex-col gap-4 px-6 py-5">
              {memberError && (
                <div
                  role="alert"
                  className="rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2 text-xs text-[var(--accent-ink)]"
                >
                  {memberError}
                </div>
              )}
              {membersBoard.role === "OWNER" && (
                <form onSubmit={handleInvite} className="flex gap-2">
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="email-kolaborator@perusahaan.id"
                    aria-label="Email kolaborator"
                    className="h-10 min-w-0 flex-1 rounded-md border border-[var(--hairline)] px-3 text-sm outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="submit"
                    disabled={memberLoading}
                    className="inline-flex h-10 shrink-0 items-center rounded-md bg-[var(--ink-primary)] px-4 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50"
                  >
                    Undang
                  </button>
                </form>
              )}

              <div className="divide-y divide-[var(--hairline)]">
                {membersBoard.members.map((m) => (
                  <div
                    key={m.userId}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{m.name}</div>
                      <div className="truncate text-xs text-[var(--ink-muted)]">{m.email}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-[11px] font-medium ${
                          m.role === "OWNER"
                            ? "bg-[var(--ink-primary)] text-white"
                            : "border border-[var(--hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
                        }`}
                      >
                        {m.role}
                      </span>
                      {membersBoard.role === "OWNER" && m.role !== "OWNER" && (
                        <button
                          type="button"
                          disabled={memberLoading}
                          onClick={() => handleRemoveMember(m.userId)}
                          className="rounded px-2 py-1 text-xs text-[var(--ink-muted)] transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Board Settings Modal (Edit & Delete) */}
      {settingsBoard && (
        <BoardSettingsModal
          board={settingsBoard}
          onClose={() => setSettingsBoard(null)}
          onUpdated={(updated) => {
            setBoards((prev) =>
              prev.map((b) =>
                b.id === updated.id
                  ? {
                      ...b,
                      title: updated.title,
                      description: updated.description,
                    }
                  : b
              )
            );
            setSettingsBoard(null);
            router.refresh();
          }}
          onDeleted={(boardId) => {
            setBoards((prev) => prev.filter((b) => b.id !== boardId));
            setSettingsBoard(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
