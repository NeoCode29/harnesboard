"use client";

import { useEffect, useState } from "react";

export interface BoardSettingsTarget {
  id: string;
  title: string;
  description: string | null;
  totalCards: number;
  contextDocCount: number;
  uiPageCount: number;
  traceLogCount?: number;
}

interface BoardSettingsModalProps {
  board: BoardSettingsTarget;
  onClose: () => void;
  onUpdated: (updated: {
    id: string;
    title: string;
    description: string | null;
  }) => void;
  onDeleted: (boardId: string) => void;
}

/**
 * Reusable OWNER-only modal for editing board metadata and permanently deleting a board.
 */
export function BoardSettingsModal({
  board,
  onClose,
  onUpdated,
  onDeleted,
}: BoardSettingsModalProps) {
  const [title, setTitle] = useState(board.title);
  const [description, setDescription] = useState(board.description ?? "");
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [confirmTitle, setConfirmTitle] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const trimmedTitle = title.trim();
  const normalizedDesc = description.trim() === "" ? null : description.trim();
  const hasChanges =
    trimmedTitle !== board.title ||
    normalizedDesc !== (board.description ?? null);
  const canDelete = confirmTitle === board.title && !saving && !deleting;

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !saving && !deleting) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, saving, deleting]);

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!hasChanges || saving || deleting) return;
    setEditError(null);
    setSaving(true);

    try {
      const res = await fetch(`/api/boards/${board.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmedTitle,
          description: normalizedDesc,
        }),
      });

      const body = (await res.json()) as {
        data?: {
          board: {
            id: string;
            title: string;
            description: string | null;
          };
        };
        error?: string;
      };

      if (!res.ok || !body.data?.board) {
        setEditError(body.error ?? "Gagal memperbarui informasi board.");
        return;
      }

      onUpdated({
        id: body.data.board.id,
        title: body.data.board.title,
        description: body.data.board.description,
      });
    } catch {
      setEditError("Tidak dapat terhubung ke server.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!canDelete) return;
    setDeleteError(null);
    setDeleting(true);

    try {
      const res = await fetch(`/api/boards/${board.id}`, {
        method: "DELETE",
      });

      const body = (await res.json()) as {
        data?: { deleted: boolean; id: string };
        error?: string;
      };

      if (!res.ok || !body.data?.deleted) {
        setDeleteError(body.error ?? "Gagal menghapus board.");
        return;
      }

      onDeleted(board.id);
    } catch {
      setDeleteError("Tidak dapat terhubung ke server.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="board-settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving && !deleting) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)]">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--hairline)] px-6 py-4">
          <div className="min-w-0">
            <h3
              id="board-settings-modal-title"
              className="text-base font-semibold"
            >
              Pengaturan Board
            </h3>
            <p className="truncate text-xs text-[var(--ink-muted)]">
              {board.title}
            </p>
          </div>
          <button
            type="button"
            aria-label="Tutup dialog"
            disabled={saving || deleting}
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-sm text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        <div className="flex flex-col gap-6 px-6 py-5">
          {/* Edit Informasi Board */}
          <form onSubmit={handleSave} className="flex flex-col gap-4">
            {editError && (
              <div
                role="alert"
                className="rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2 text-xs text-[var(--accent-ink)]"
              >
                {editError}
              </div>
            )}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="edit-board-name"
                className="text-xs font-medium uppercase tracking-wider text-[var(--ink-secondary)]"
              >
                Nama Board
              </label>
              <input
                id="edit-board-name"
                type="text"
                required
                minLength={2}
                maxLength={100}
                disabled={saving || deleting}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="h-10 rounded-md border border-[var(--hairline)] px-3 text-sm outline-none focus:border-[var(--accent)] disabled:bg-[var(--bg-surface)]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="edit-board-desc"
                className="text-xs font-medium uppercase tracking-wider text-[var(--ink-secondary)]"
              >
                Deskripsi Singkat (Opsional)
              </label>
              <textarea
                id="edit-board-desc"
                rows={3}
                maxLength={500}
                disabled={saving || deleting}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Tambahkan ringkasan tujuan board..."
                className="rounded-md border border-[var(--hairline)] p-3 text-sm outline-none focus:border-[var(--accent)] disabled:bg-[var(--bg-surface)]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={saving || deleting}
                onClick={onClose}
                className="inline-flex h-10 items-center rounded-md border border-[var(--hairline)] px-4 text-sm font-medium transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={!hasChanges || trimmedTitle.length < 2 || saving || deleting}
                className="inline-flex h-10 items-center rounded-md bg-[var(--accent-cta)] px-4 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-cta-hover)] disabled:opacity-50"
              >
                {saving ? "Menyimpan..." : "Simpan Perubahan"}
              </button>
            </div>
          </form>

          {/* Danger Zone */}
          <section className="rounded-lg border border-red-200 bg-red-50/50 p-4">
            <h4 className="text-sm font-semibold text-red-700">Danger Zone</h4>
            <p className="mt-1 text-xs leading-relaxed text-red-700/90">
              Menghapus board bersifat permanen dan tidak dapat dibatalkan.
              Data berikut akan ikut terhapus secara cascade:{" "}
              <span className="font-mono font-semibold">
                {board.totalCards} card
              </span>
              ,{" "}
              <span className="font-mono font-semibold">
                {board.contextDocCount} dokumen Living Context
              </span>
              ,{" "}
              <span className="font-mono font-semibold">
                {board.uiPageCount} halaman UI Studio
              </span>
              , serta{" "}
              <span className="font-mono font-semibold">
                {board.traceLogCount !== undefined
                  ? `${board.traceLogCount} catatan Trace Log`
                  : "seluruh catatan Trace Log"}
              </span>
              .
            </p>

            {deleteError && (
              <div
                role="alert"
                className="mt-3 rounded-md border border-red-300 bg-white px-3 py-2 text-xs text-red-700"
              >
                {deleteError}
              </div>
            )}

            <div className="mt-3 flex flex-col gap-1.5">
              <label
                htmlFor="confirm-delete-board-title"
                className="text-xs text-red-800"
              >
                Ketik{" "}
                <span className="rounded bg-red-100 px-1.5 py-0.5 font-mono font-semibold">
                  {board.title}
                </span>{" "}
                untuk konfirmasi hapus:
              </label>
              <input
                id="confirm-delete-board-title"
                type="text"
                disabled={saving || deleting}
                value={confirmTitle}
                onChange={(e) => setConfirmTitle(e.target.value)}
                placeholder={board.title}
                autoComplete="off"
                className="h-9 rounded-md border border-red-200 bg-white px-3 text-sm outline-none focus:border-red-500 disabled:opacity-50"
              />
            </div>

            <div className="mt-3 flex justify-end">
              <button
                type="button"
                disabled={!canDelete}
                onClick={handleDelete}
                className="inline-flex h-9 items-center rounded-md bg-red-600 px-4 text-xs font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {deleting ? "Menghapus..." : "Hapus Board Permanen"}
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
