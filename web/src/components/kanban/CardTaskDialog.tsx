"use client";

import { useEffect, useState } from "react";
import { FIXED_COLUMN_TITLES, type ReportItem } from "@/types/domain";

interface CardDetailData {
  id: string;
  title: string;
  description: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  tags: string[];
  reportStatus: "NONE" | "CLAIMED" | "VERIFIED" | "REJECTED";
  reportItems: ReportItem[];
  revisionCount: number;
  createdAt: string;
  updatedAt: string;
  column: {
    id: string;
    title: string;
    boardId: string;
  };
  uiAnnotations: Array<{
    id: string;
    posX: number;
    posY: number;
    width?: number;
    height?: number;
    comment: string;
    status: "OPEN" | "RESOLVED";
    page: { id: string; title: string; path: string };
  }>;
  comments: Array<{
    id: string;
    authorName: string;
    isAiGenerated: boolean;
    content: string;
    createdAt: string;
  }>;
}

interface CardTaskDialogProps {
  cardId: string;
  onClose: () => void;
  onChanged: () => void;
  onSwitchTab?: (tab: "kanban" | "context" | "ui-studio" | "trace-log") => void;
}

export function CardTaskDialog({
  cardId,
  onClose,
  onChanged,
  onSwitchTab,
}: CardTaskDialogProps) {
  const [card, setCard] = useState<CardDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [decisions, setDecisions] = useState<
    Record<string, { status: "VERIFIED" | "REJECTED"; note: string }>
  >({});
  const [commentText, setCommentText] = useState("");
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editTags, setEditTags] = useState("");

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (isEditing && !saving) {
        setIsEditing(false);
        return;
      }
      if (!saving) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isEditing, saving, onClose]);

  function applyLoadedCard(loaded: CardDetailData) {
    setCard(loaded);
    const nextDecisions: Record<
      string,
      { status: "VERIFIED" | "REJECTED"; note: string }
    > = {};
    for (const item of loaded.reportItems) {
      nextDecisions[item.id] = {
        status: item.status === "REJECTED" ? "REJECTED" : "VERIFIED",
        note: item.note ?? "",
      };
    }
    setDecisions(nextDecisions);
  }

  async function fetchCard() {
    setError(null);
    try {
      const res = await fetch(`/api/cards/${cardId}`);
      const body = (await res.json()) as {
        data?: { card: CardDetailData };
        error?: string;
      };
      if (!res.ok || !body.data) {
        setError(body.error ?? "Gagal memuat detail kartu.");
        return;
      }
      applyLoadedCard(body.data.card);
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch(`/api/cards/${cardId}`)
      .then(async (res) => {
        const body = (await res.json()) as {
          data?: { card: CardDetailData };
          error?: string;
        };
        if (!active) return;
        if (!res.ok || !body.data) {
          setError(body.error ?? "Gagal memuat detail kartu.");
          return;
        }
        applyLoadedCard(body.data.card);
      })
      .catch(() => {
        if (active) setError("Tidak dapat terhubung ke server.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cardId]);

  async function handleSaveVerification() {
    if (!card || card.reportItems.length === 0) return;
    setSaving(true);
    setError(null);
    try {
      const items = card.reportItems.map((item) => ({
        id: item.id,
        status: decisions[item.id]?.status ?? "VERIFIED",
        note: decisions[item.id]?.note?.trim() || undefined,
      }));
      const res = await fetch(`/api/cards/${card.id}/report/verify`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(body.error ?? "Gagal menyimpan verifikasi.");
        return;
      }
      await fetchCard();
      onChanged();
    } finally {
      setSaving(false);
    }
  }

  async function handleMoveColumn(targetColumn: string) {
    if (!card) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/cards/${card.id}/move`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetColumn }),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(body.error ?? "Gagal memindahkan kolom.");
        return;
      }
      await fetchCard();
      onChanged();
    } finally {
      setSaving(false);
    }
  }

  async function handlePriorityChange(priority: CardDetailData["priority"]) {
    if (!card) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/cards/${card.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ priority }),
      });
      if (res.ok) {
        await fetchCard();
        onChanged();
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleAddComment(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!card || !commentText.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/cards/${card.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: commentText.trim() }),
      });
      if (res.ok) {
        setCommentText("");
        await fetchCard();
        onChanged();
      }
    } finally {
      setSaving(false);
    }
  }

  function startEditing() {
    if (!card) return;
    setEditTitle(card.title);
    setEditDescription(card.description);
    setEditTags(card.tags.join(", "));
    setError(null);
    setIsEditing(true);
  }

  async function handleSaveEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!card) return;
    const trimmedTitle = editTitle.trim();
    if (trimmedTitle.length < 2) {
      setError("Judul tugas minimal 2 karakter.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const tags = editTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const res = await fetch(`/api/cards/${card.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmedTitle,
          description: editDescription,
          tags,
        }),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(body.error ?? "Gagal menyimpan perubahan tugas.");
        return;
      }
      setIsEditing(false);
      await fetchCard();
      onChanged();
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyId() {
    if (!card) return;
    await navigator.clipboard.writeText(card.id);
    setCopiedId(true);
    window.setTimeout(() => setCopiedId(false), 1500);
  }

  async function handleDeleteCard() {
    if (!card) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/cards/${card.id}`, { method: "DELETE" });
      if (res.ok) {
        onChanged();
        onClose();
      }
    } finally {
      setSaving(false);
    }
  }

  const openPins =
    card?.uiAnnotations.filter((pin) => pin.status === "OPEN") ?? [];
  const verifiedCount =
    card?.reportItems.filter((item) => item.status === "VERIFIED").length ?? 0;
  const totalItems = card?.reportItems.length ?? 0;
  const adherenceScore =
    totalItems > 0 ? `${((verifiedCount / totalItems) * 100).toFixed(1)}%` : "—";
  const canMoveDone =
    card?.reportStatus === "VERIFIED" && openPins.length === 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="card-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving && !isEditing) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/45 p-4 sm:p-8"
    >
      <section className="my-4 w-full max-w-5xl overflow-hidden rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-canvas)]">
        {/* Topbar */}
        <header className="flex items-center justify-between gap-3 border-b border-[var(--hairline)] px-4 py-4 sm:px-6">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold">
              {card ? card.id.slice(-6).toUpperCase() : "..."}
            </span>
            <span className="text-[var(--ink-muted)]">/</span>
            <span className="rounded border border-[var(--hairline)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] font-medium">
              {card?.column.title.toUpperCase() ?? "LOADING"}
            </span>
            {openPins.length > 0 && (
              <span className="rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--accent-ink)]">
                {openPins.length} PIN OPEN
              </span>
            )}
            {card && (
              <span className="font-mono text-xs text-[var(--ink-muted)]">
                rev: {card.revisionCount}
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {card && (
              <button
                type="button"
                onClick={() => void handleCopyId()}
                className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-md border border-[var(--hairline)] px-2.5 text-xs font-medium transition-colors hover:bg-[var(--bg-subtle)]"
              >
                {copiedId ? "Tersalin" : "Salin ID"}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup dialog"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-sm text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
            >
              ✕
            </button>
          </div>
        </header>

        {loading ? (
          <div className="px-6 py-16 text-center text-sm text-[var(--ink-muted)]">
            Memuat detail kartu...
          </div>
        ) : !card ? (
          <div
            role="alert"
            className="px-6 py-12 text-center text-sm text-[var(--accent-ink)]"
          >
            {error ?? "Kartu tidak ditemukan."}
          </div>
        ) : (
          <>
            {error && (
              <div
                role="alert"
                className="mx-6 mt-5 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3 text-sm text-[var(--accent-ink)]"
              >
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-[1fr_290px]">
              {/* Left Main Column */}
              <div className="flex flex-col gap-7 p-4 sm:p-6">
                {/* 1. Title, Description & Edit Task */}
                <div>
                  {isEditing ? (
                    <form
                      onSubmit={(e) => void handleSaveEdit(e)}
                      className="flex flex-col gap-3.5 rounded-lg border border-[var(--hairline)] bg-[var(--bg-surface)] p-4"
                    >
                      <div className="flex flex-col gap-1.5">
                        <label
                          htmlFor="edit-card-title"
                          className="text-xs font-medium uppercase tracking-wider text-[var(--ink-secondary)]"
                        >
                          Judul Tugas
                        </label>
                        <input
                          id="edit-card-title"
                          type="text"
                          required
                          minLength={2}
                          maxLength={200}
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="h-10 rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-3 text-sm outline-none focus:border-[var(--accent)]"
                        />
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label
                          htmlFor="edit-card-description"
                          className="text-xs font-medium uppercase tracking-wider text-[var(--ink-secondary)]"
                        >
                          Deskripsi
                        </label>
                        <textarea
                          id="edit-card-description"
                          rows={4}
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          placeholder="Tambahkan detail spesifikasi atau kriteria penerimaan..."
                          className="rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] p-3 text-sm outline-none focus:border-[var(--accent)]"
                        />
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label
                          htmlFor="edit-card-tags"
                          className="text-xs font-medium uppercase tracking-wider text-[var(--ink-secondary)]"
                        >
                          Tags (pisahkan koma)
                        </label>
                        <input
                          id="edit-card-tags"
                          type="text"
                          value={editTags}
                          onChange={(e) => setEditTags(e.target.value)}
                          placeholder="review-gate, api, security"
                          className="h-10 rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-3 font-mono text-xs outline-none focus:border-[var(--accent)]"
                        />
                      </div>

                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => setIsEditing(false)}
                          className="inline-flex h-9 items-center rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-3.5 text-xs font-medium transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-50"
                        >
                          Batal
                        </button>
                        <button
                          type="submit"
                          disabled={saving}
                          className="inline-flex h-9 items-center rounded-md bg-[var(--ink-primary)] px-4 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50"
                        >
                          {saving ? "Menyimpan..." : "Simpan Perubahan"}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-3">
                        <h2
                          id="card-dialog-title"
                          className="text-xl font-semibold tracking-tight"
                        >
                          {card.title}
                        </h2>
                        <button
                          type="button"
                          onClick={startEditing}
                          className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                        >
                          Edit Tugas
                        </button>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[var(--ink-secondary)]">
                        {card.description || "Belum ada deskripsi tugas."}
                      </p>
                      {card.tags.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {card.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded border border-[var(--hairline)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] text-[var(--ink-secondary)]"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* 2. Linked UI Studio Pins */}
                {card.uiAnnotations.length > 0 && (
                  <div>
                    <div className="mb-3 flex items-center justify-between">
                      <span className="font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
                        Linked UI Studio Blocks
                      </span>
                      <span className="font-mono text-xs text-[var(--ink-muted)]">
                        {openPins.length} OPEN ·{" "}
                        {card.uiAnnotations.length - openPins.length} RESOLVED
                      </span>
                    </div>
                    <div className="flex flex-col gap-2">
                      {card.uiAnnotations.map((pin, idx) => (
                        <div
                          key={pin.id}
                          className={`flex items-center justify-between gap-3 rounded-md border p-3 ${
                            pin.status === "OPEN"
                              ? "border-[var(--accent-border)] bg-[var(--accent-soft)]"
                              : "border-[var(--hairline)] bg-[var(--bg-surface)]"
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white ${
                                pin.status === "OPEN"
                                  ? "bg-[var(--accent)]"
                                  : "bg-[var(--ink-muted)]"
                              }`}
                            >
                              {idx + 1}
                            </span>
                            <div>
                              <div className="text-xs font-semibold">
                                {pin.comment}
                              </div>
                              <div className="font-mono text-[11px] text-[var(--ink-muted)]">
                                {pin.page.path} · Area ({Math.round(pin.posX)}%,{" "}
                                {Math.round(pin.posY)}%)
                                {pin.width && pin.height
                                  ? ` · ${Math.round(pin.width)}%×${Math.round(pin.height)}%`
                                  : ""}{" "}
                                · {pin.status}
                              </div>
                            </div>
                          </div>
                          {onSwitchTab && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onSwitchTab("ui-studio");
                              }}
                              className="shrink-0 rounded border border-[var(--hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--bg-subtle)]"
                            >
                              UI Studio
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3. Review Gate — Context Report Checklist */}
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <span className="font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
                        Review Gate · Context Report
                      </span>
                      <p className="text-xs text-[var(--ink-muted)]">
                        Verifikasi bukti kode oleh Human Reviewer
                      </p>
                    </div>
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-[11px] font-medium ${
                        card.reportStatus === "VERIFIED"
                          ? "bg-[var(--ink-primary)] text-white"
                          : card.reportStatus === "REJECTED"
                            ? "border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                            : "border border-[var(--hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
                      }`}
                    >
                      {card.reportStatus}
                    </span>
                  </div>

                  {card.reportItems.length === 0 ? (
                    <div className="rounded-md border border-dashed border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-4 py-6 text-center text-xs text-[var(--ink-muted)]">
                      Belum ada Context Report dari AI Agent. Kartu tidak dapat
                      masuk ke kolom <strong>Review</strong> sebelum{" "}
                      <span className="font-mono">submit_context_report</span>{" "}
                      dikirim.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {card.reportItems.map((item) => {
                        const dec = decisions[item.id] ?? {
                          status: "VERIFIED",
                          note: "",
                        };
                        const isRejected = dec.status === "REJECTED";
                        return (
                          <div
                            key={item.id}
                            className={`rounded-md border p-3.5 ${
                              isRejected
                                ? "border-[var(--accent-border)] bg-[var(--accent-soft)]"
                                : "border-[var(--hairline)] bg-[var(--bg-canvas)]"
                            }`}
                          >
                            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                              <div>
                                <div className="text-xs font-semibold">
                                  {item.rule}
                                </div>
                                <div className="mt-0.5 font-mono text-[11px] text-[var(--ink-muted)]">
                                  {item.file} : {item.lines}
                                </div>
                              </div>
                              <div className="inline-flex shrink-0 overflow-hidden rounded border border-[var(--hairline)] bg-[var(--bg-canvas)]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDecisions((prev) => ({
                                      ...prev,
                                      [item.id]: {
                                        ...dec,
                                        status: "VERIFIED",
                                      },
                                    }))
                                  }
                                  className={`px-2.5 py-1 text-[11px] font-semibold ${
                                    dec.status === "VERIFIED"
                                      ? "bg-[var(--ink-primary)] text-white"
                                      : "text-[var(--ink-secondary)]"
                                  }`}
                                >
                                  VERIFIED
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDecisions((prev) => ({
                                      ...prev,
                                      [item.id]: {
                                        ...dec,
                                        status: "REJECTED",
                                      },
                                    }))
                                  }
                                  className={`border-l border-[var(--hairline)] px-2.5 py-1 text-[11px] font-semibold ${
                                    dec.status === "REJECTED"
                                      ? "bg-[var(--accent-cta)] text-white"
                                      : "text-[var(--ink-secondary)]"
                                  }`}
                                >
                                  REJECTED
                                </button>
                              </div>
                            </div>
                            {isRejected && (
                              <input
                                type="text"
                                value={dec.note}
                                onChange={(e) =>
                                  setDecisions((prev) => ({
                                    ...prev,
                                    [item.id]: {
                                      ...dec,
                                      note: e.target.value,
                                    },
                                  }))
                                }
                                placeholder="Catatan perbaikan untuk AI Agent..."
                                className="mt-2.5 h-8 w-full rounded border border-[var(--accent-border)] bg-[var(--bg-canvas)] px-2.5 text-xs outline-none focus:border-[var(--accent)]"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 4. Comments Thread */}
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <span className="font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
                      Diskusi &amp; Progres ({card.comments.length})
                    </span>
                    <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                      AI + HUMAN
                    </span>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    {card.comments.map((c) => (
                      <div
                        key={c.id}
                        className={`rounded-md border border-[var(--hairline)] p-3.5 ${
                          c.isAiGenerated
                            ? "bg-[var(--bg-surface)]"
                            : "bg-[var(--bg-canvas)]"
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-2 font-medium">
                            <span
                              className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                                c.isAiGenerated
                                  ? "border border-[var(--hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)]"
                                  : "bg-[var(--ink-primary)] text-white"
                              }`}
                            >
                              {c.isAiGenerated ? "AI" : "HUMAN"}
                            </span>
                            {c.authorName}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                            {new Date(c.createdAt).toLocaleTimeString("id-ID", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                        <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-[var(--ink-secondary)]">
                          {c.content}
                        </p>
                      </div>
                    ))}

                    <form
                      onSubmit={handleAddComment}
                      className="mt-1 flex flex-col gap-2"
                    >
                      <textarea
                        rows={2}
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        placeholder="Tulis komentar perbaikan atau catatan review..."
                        className="rounded-md border border-[var(--hairline)] p-2.5 text-xs outline-none focus:border-[var(--accent)]"
                      />
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={saving || !commentText.trim()}
                          className="inline-flex h-8 items-center rounded bg-[var(--ink-primary)] px-3 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
                        >
                          Kirim Komentar
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              </div>

              {/* Right Sidebar */}
              <aside className="flex flex-col gap-5 border-t border-[var(--hairline)] bg-[var(--bg-surface)] p-5 lg:border-l lg:border-t-0">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-secondary)]">
                    Kolom Kanban
                  </label>
                  <select
                    value={card.column.title}
                    disabled={saving}
                    onChange={(e) => void handleMoveColumn(e.target.value)}
                    className="h-9 rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-2.5 text-xs outline-none focus:border-[var(--accent)]"
                  >
                    {FIXED_COLUMN_TITLES.map((col) => (
                      <option key={col} value={col}>
                        {col}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-secondary)]">
                    Prioritas
                  </label>
                  <select
                    value={card.priority}
                    disabled={saving}
                    onChange={(e) =>
                      void handlePriorityChange(
                        e.target.value as CardDetailData["priority"]
                      )
                    }
                    className="h-9 rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-2.5 text-xs outline-none focus:border-[var(--accent)]"
                  >
                    <option value="LOW">LOW</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="HIGH">HIGH</option>
                    <option value="URGENT">URGENT</option>
                  </select>
                </div>

                <div className="rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] p-3.5 text-xs">
                  <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                    Ringkasan Gate
                  </div>
                  <div className="flex justify-between border-b border-[var(--hairline)] py-1.5">
                    <span className="text-[var(--ink-muted)]">Report</span>
                    <span className="font-mono font-medium">
                      {card.reportStatus}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-[var(--hairline)] py-1.5">
                    <span className="text-[var(--ink-muted)]">Adherence</span>
                    <span className="font-mono font-semibold">
                      {adherenceScore}
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-[var(--hairline)] py-1.5">
                    <span className="text-[var(--ink-muted)]">Revisi</span>
                    <span className="font-mono">{card.revisionCount}x</span>
                  </div>
                  <div className="flex justify-between pt-1.5">
                    <span className="text-[var(--ink-muted)]">UI Pins</span>
                    <span className="font-mono">
                      {openPins.length} OPEN
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleDeleteCard()}
                  className="inline-flex h-9 w-full items-center justify-center rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                >
                  Hapus Kartu
                </button>
              </aside>
            </div>

            {/* Footer */}
            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hairline)] bg-[var(--bg-surface)] px-6 py-3.5">
              <span className="text-xs text-[var(--ink-muted)]">
                Verifikasi otomatis dicatat ke{" "}
                <span className="font-mono">TraceLog</span>.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-8 items-center rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-3 text-xs font-medium hover:bg-[var(--bg-subtle)]"
                >
                  Tutup
                </button>
                {card.reportItems.length > 0 && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveVerification()}
                    className="inline-flex h-9 items-center rounded-md bg-[var(--accent-cta)] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-cta-hover)] disabled:opacity-50"
                  >
                    Simpan Verifikasi
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving || !canMoveDone}
                  onClick={() => void handleMoveColumn("Done")}
                  className="inline-flex h-8 items-center rounded-md bg-[var(--ink-primary)] px-3.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Pindah ke Done
                </button>
              </div>
            </footer>
          </>
        )}
      </section>
    </div>
  );
}
