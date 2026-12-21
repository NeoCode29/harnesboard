"use client";

import { useEffect, useState } from "react";

interface ContextDocSummary {
  id: string;
  fileName: string;
  title: string;
  scope: "CORE" | "FEATURE";
  version: number;
  updatedAt: string;
}

interface ContextDocFull extends ContextDocSummary {
  content: string;
}

interface LivingContextTabProps {
  boardId: string;
  onCountChange?: (count: number) => void;
}

export function LivingContextTab({
  boardId,
  onCountChange,
}: LivingContextTabProps) {
  const [docs, setDocs] = useState<ContextDocSummary[]>([]);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [activeDoc, setActiveDoc] = useState<ContextDocFull | null>(null);
  const [editorTitle, setEditorTitle] = useState("");
  const [editorScope, setEditorScope] = useState<"CORE" | "FEATURE">("CORE");
  const [editorContent, setEditorContent] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newScope, setNewScope] = useState<"CORE" | "FEATURE">("CORE");

  useEffect(() => {
    if (!createOpen && !confirmDeleteOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape" || saving) return;
      if (confirmDeleteOpen) {
        setConfirmDeleteOpen(false);
      } else if (createOpen) {
        setCreateOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [createOpen, confirmDeleteOpen, saving]);

  async function loadDocContent(fileName: string) {
    setError(null);
    const res = await fetch(
      `/api/boards/${boardId}/context/${encodeURIComponent(fileName)}`
    );
    const body = (await res.json()) as {
      data?: { doc: ContextDocFull };
      error?: string;
    };
    if (!res.ok || !body.data) {
      setError(body.error ?? "Gagal memuat isi dokumen.");
      return;
    }
    const d = body.data.doc;
    setActiveDoc(d);
    setEditorTitle(d.title);
    setEditorScope(d.scope);
    setEditorContent(d.content);
  }

  async function reloadList(preferFile?: string | null) {
    const res = await fetch(`/api/boards/${boardId}/context`);
    const body = (await res.json()) as {
      data?: { documents: ContextDocSummary[] };
      error?: string;
    };
    if (!res.ok || !body.data) {
      setError(body.error ?? "Gagal memuat daftar dokumen konteks.");
      return;
    }
    const list = body.data.documents;
    setDocs(list);
    onCountChange?.(list.length);
    const target = preferFile ?? selectedFile ?? list[0]?.fileName ?? null;
    if (target && list.some((d) => d.fileName === target)) {
      setSelectedFile(target);
      await loadDocContent(target);
    } else {
      setSelectedFile(null);
      setActiveDoc(null);
    }
  }

  useEffect(() => {
    let active = true;
    fetch(`/api/boards/${boardId}/context`)
      .then(async (res) => {
        const body = (await res.json()) as {
          data?: { documents: ContextDocSummary[] };
          error?: string;
        };
        if (!active) return;
        if (!res.ok || !body.data) {
          setError(body.error ?? "Gagal memuat daftar dokumen konteks.");
          return;
        }
        const list = body.data.documents;
        setDocs(list);
        onCountChange?.(list.length);
        const first = list[0]?.fileName ?? null;
        if (first) {
          setSelectedFile(first);
          const docRes = await fetch(
            `/api/boards/${boardId}/context/${encodeURIComponent(first)}`
          );
          const docBody = (await docRes.json()) as {
            data?: { doc: ContextDocFull };
          };
          if (active && docRes.ok && docBody.data) {
            const d = docBody.data.doc;
            setActiveDoc(d);
            setEditorTitle(d.title);
            setEditorScope(d.scope);
            setEditorContent(d.content);
          }
        }
      })
      .catch(() => {
        if (active) setError("Tidak dapat terhubung ke server.");
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });

    return () => {
      active = false;
    };
  }, [boardId, onCountChange]);

  async function handleSave() {
    if (!selectedFile) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(
        `/api/boards/${boardId}/context/${encodeURIComponent(selectedFile)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: editorTitle.trim() || selectedFile,
            scope: editorScope,
            content: editorContent,
          }),
        }
      );
      const body = (await res.json()) as {
        data?: { document: ContextDocFull };
        error?: string;
      };
      if (!res.ok || !body.data) {
        setError(body.error ?? "Gagal menyimpan dokumen.");
        return;
      }
      const saved = body.data.document;
      setActiveDoc(saved);
      setMessage(`${saved.fileName} disimpan — versi naik otomatis ke v${saved.version}.`);
      await reloadList(saved.fileName);
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateDoc(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const fileName = newFileName.trim();
      const res = await fetch(
        `/api/boards/${boardId}/context/${encodeURIComponent(fileName)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: newTitle.trim() || fileName.replace(/\.(md|json)$/i, ""),
            scope: newScope,
            content: `# ${newTitle.trim() || fileName}\n\n`,
          }),
        }
      );
      const body = (await res.json()) as {
        data?: { document: ContextDocFull };
        error?: string;
      };
      if (!res.ok || !body.data) {
        setError(body.error ?? "Gagal membuat dokumen baru.");
        return;
      }
      setCreateOpen(false);
      setNewFileName("");
      setNewTitle("");
      setMessage(`Dokumen ${body.data.document.fileName} dibuat (v1).`);
      await reloadList(body.data.document.fileName);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!selectedFile) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/boards/${boardId}/context/${encodeURIComponent(selectedFile)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        setError(body.error ?? "Gagal menghapus dokumen.");
        return;
      }
      setConfirmDeleteOpen(false);
      setMessage(`Dokumen ${selectedFile} dihapus.`);
      await reloadList(null);
    } finally {
      setSaving(false);
    }
  }

  const coreDocs = docs.filter((d) => d.scope === "CORE");
  const featureDocs = docs.filter((d) => d.scope === "FEATURE");

  if (loadingList) {
    return (
      <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-12 text-center text-sm text-[var(--ink-muted)]">
        Memuat Living Context Hub...
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <div
          role="alert"
          className="rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3 text-xs text-[var(--accent-ink)]"
        >
          {error}
        </div>
      )}
      {message && (
        <div
          role="status"
          className="rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-4 py-3 text-xs text-[var(--ink-primary)]"
        >
          {message}
        </div>
      )}

      {docs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--hairline-strong)] bg-[var(--bg-canvas)] px-6 py-16 text-center">
          <h2 className="text-base font-semibold">Living Context Masih Kosong</h2>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[var(--ink-secondary)]">
            Board baru dimulai dengan folder <span className="font-mono">docs/context/</span> kosong. Buat dokumen pertama langsung di Web atau dorong dari repositori lokal dengan{" "}
            <span className="font-mono">harness sync --push</span>.
          </p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="mt-5 inline-flex h-10 items-center rounded-md bg-[var(--accent-cta)] px-5 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-cta-hover)]"
          >
            + Buat Dokumen Pertama
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 overflow-hidden rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] lg:grid-cols-[280px_1fr]">
          {/* Flat Sidebar */}
          <aside className="flex flex-col justify-between border-b border-[var(--hairline)] bg-[var(--bg-surface)] p-4 lg:border-b-0 lg:border-r">
            <div className="flex flex-col gap-5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold">
                  docs/context/
                </span>
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="inline-flex h-8 items-center rounded-md bg-[var(--ink-primary)] px-2.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800"
                >
                  + Baru
                </button>
              </div>

              <div>
                <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                  CORE ({coreDocs.length})
                </div>
                <div className="flex flex-col gap-1">
                  {coreDocs.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        setSelectedFile(d.fileName);
                        setMessage(null);
                        void loadDocContent(d.fileName);
                      }}
                      className={`flex items-center justify-between rounded px-2.5 py-2 text-left text-xs transition-colors ${
                        selectedFile === d.fileName
                          ? "bg-[var(--bg-canvas)] font-semibold text-[var(--ink-primary)] ring-1 ring-[var(--hairline)]"
                          : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                      }`}
                    >
                      <span className="truncate font-mono">{d.fileName}</span>
                      <span className="ml-2 shrink-0 font-mono text-[10px] text-[var(--ink-muted)]">
                        v{d.version}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                  FEATURE ({featureDocs.length})
                </div>
                <div className="flex flex-col gap-1">
                  {featureDocs.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => {
                        setSelectedFile(d.fileName);
                        setMessage(null);
                        void loadDocContent(d.fileName);
                      }}
                      className={`flex items-center justify-between rounded px-2.5 py-2 text-left text-xs transition-colors ${
                        selectedFile === d.fileName
                          ? "bg-[var(--bg-canvas)] font-semibold text-[var(--ink-primary)] ring-1 ring-[var(--hairline)]"
                          : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                      }`}
                    >
                      <span className="truncate font-mono">{d.fileName}</span>
                      <span className="ml-2 shrink-0 font-mono text-[10px] text-[var(--ink-muted)]">
                        v{d.version}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </aside>

          {/* Editor Panel */}
          <div className="flex flex-col">
            {activeDoc ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hairline)] px-6 py-4">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-sm font-semibold">
                      {activeDoc.fileName}
                    </span>
                    <span className="rounded bg-[var(--ink-primary)] px-2 py-0.5 font-mono text-[11px] font-medium text-white">
                      v{activeDoc.version}
                    </span>
                    <span className="rounded border border-[var(--hairline)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">
                      {activeDoc.scope}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setConfirmDeleteOpen(true)}
                      className="inline-flex h-9 items-center rounded-md border border-[var(--hairline)] px-3 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                    >
                      Hapus
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave()}
                      className="inline-flex h-9 items-center rounded-md bg-[var(--accent-cta)] px-4 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-cta-hover)] disabled:opacity-50"
                    >
                      {saving ? "Menyimpan..." : `Simpan (→ v${activeDoc.version + 1})`}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-4 p-6">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_160px]">
                    <input
                      type="text"
                      value={editorTitle}
                      onChange={(e) => setEditorTitle(e.target.value)}
                      placeholder="Judul Dokumen"
                      className="h-9 rounded-md border border-[var(--hairline)] px-3 text-sm font-medium outline-none focus:border-[var(--accent)]"
                    />
                    <select
                      value={editorScope}
                      onChange={(e) =>
                        setEditorScope(e.target.value as "CORE" | "FEATURE")
                      }
                      className="h-9 rounded-md border border-[var(--hairline)] px-2.5 font-mono text-xs"
                    >
                      <option value="CORE">CORE</option>
                      <option value="FEATURE">FEATURE</option>
                    </select>
                  </div>

                  <textarea
                    rows={18}
                    value={editorContent}
                    onChange={(e) => setEditorContent(e.target.value)}
                    className="w-full rounded-md border border-[var(--hairline)] bg-[var(--bg-surface)] p-4 font-mono text-xs leading-relaxed outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </>
            ) : (
              <div className="p-12 text-center text-xs text-[var(--ink-muted)]">
                Pilih dokumen di sidebar kiri untuk melihat atau mengedit isinya.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create Context Doc Modal */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-context-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) {
              setCreateOpen(false);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-md rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)]">
            <div className="flex items-center justify-between border-b border-[var(--hairline)] px-6 py-4">
              <h3 id="create-context-title" className="text-base font-semibold">
                Buat Dokumen Konteks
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
            <form
              onSubmit={handleCreateDoc}
              className="flex flex-col gap-4 px-6 py-5"
            >
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="context-new-filename"
                  className="text-xs font-medium uppercase tracking-wider text-[var(--ink-secondary)]"
                >
                  Nama File (.md atau .json)
                </label>
                <input
                  id="context-new-filename"
                  type="text"
                  required
                  value={newFileName}
                  onChange={(e) => setNewFileName(e.target.value)}
                  placeholder="PRD.md atau feature-auth.md"
                  className="h-10 rounded-md border border-[var(--hairline)] px-3 font-mono text-xs outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="context-new-title"
                  className="text-xs font-medium uppercase tracking-wider text-[var(--ink-secondary)]"
                >
                  Judul Dokumen
                </label>
                <input
                  id="context-new-title"
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Product Requirements Document"
                  className="h-10 rounded-md border border-[var(--hairline)] px-3 text-sm outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="context-new-scope"
                  className="text-xs font-medium uppercase tracking-wider text-[var(--ink-secondary)]"
                >
                  Scope
                </label>
                <select
                  id="context-new-scope"
                  value={newScope}
                  onChange={(e) =>
                    setNewScope(e.target.value as "CORE" | "FEATURE")
                  }
                  className="h-10 rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-2.5 font-mono text-xs outline-none focus:border-[var(--accent)]"
                >
                  <option value="CORE">CORE</option>
                  <option value="FEATURE">FEATURE</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setCreateOpen(false)}
                  className="inline-flex h-10 items-center rounded-md border border-[var(--hairline)] px-4 text-sm font-medium transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-10 items-center rounded-md bg-[var(--accent-cta)] px-4 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-cta-hover)] disabled:opacity-50"
                >
                  {saving ? "Membuat..." : "Buat Dokumen"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Context Doc Confirmation Modal */}
      {confirmDeleteOpen && activeDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-context-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) {
              setConfirmDeleteOpen(false);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-md rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)]">
            <div className="flex items-center justify-between border-b border-[var(--hairline)] px-6 py-4">
              <h3 id="delete-context-title" className="text-base font-semibold">
                Hapus Dokumen Konteks?
              </h3>
              <span className="rounded bg-red-50 px-2 py-0.5 font-mono text-xs font-medium text-red-700">
                PERMANEN
              </span>
            </div>
            <div className="px-6 py-5 text-sm text-[var(--ink-secondary)]">
              Dokumen{" "}
              <span className="font-mono font-medium text-[var(--ink-primary)]">
                {activeDoc.fileName}
              </span>{" "}
              (v{activeDoc.version}) akan dihapus secara permanen dari{" "}
              <span className="font-mono">Living Context Hub</span> board ini.
            </div>
            <div className="flex justify-end gap-2 border-t border-[var(--hairline)] px-6 py-3.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmDeleteOpen(false)}
                className="inline-flex h-9 items-center rounded-md border border-[var(--hairline)] px-4 text-sm font-medium transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleDelete()}
                className="inline-flex h-9 items-center rounded-md bg-red-600 px-4 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50"
              >
                {saving ? "Menghapus..." : "Ya, Hapus Dokumen"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
