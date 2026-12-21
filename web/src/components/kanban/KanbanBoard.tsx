"use client";

import {
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CardTaskDialog } from "@/components/kanban/CardTaskDialog";
import { FIXED_COLUMN_TITLES } from "@/types/domain";

export interface KanbanCardItem {
  id: string;
  title: string;
  description: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  tags: string[];
  reportStatus: "NONE" | "CLAIMED" | "VERIFIED" | "REJECTED";
  revisionCount: number;
  openPinCount: number;
  commentCount: number;
}

export interface KanbanColumnItem {
  id: string;
  title: string;
  order: number;
  cards: KanbanCardItem[];
}

interface KanbanBoardProps {
  boardId: string;
  initialColumns: KanbanColumnItem[];
  onSwitchTab?: (tab: "kanban" | "context" | "ui-studio" | "trace-log") => void;
}

function DraggableCard({
  card,
  onSelect,
}: {
  card: KanbanCardItem;
  onSelect: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({ id: card.id });

  const style = transform
    ? { transform: CSS.Translate.toString(transform) }
    : undefined;

  return (
    <article
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onClick={() => onSelect(card.id)}
      className={`cursor-pointer rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-4 transition-colors hover:border-[var(--hairline-strong)] ${
        isDragging ? "opacity-60 shadow-sm" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] text-[var(--ink-muted)]">
          {card.id.slice(-6).toUpperCase()} · {card.priority}
        </span>
        {card.openPinCount > 0 && (
          <span className="rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--accent-ink)]">
            {card.openPinCount} PIN
          </span>
        )}
      </div>

      <h3 className="mt-2 text-sm font-semibold leading-snug">{card.title}</h3>

      {card.tags.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1">
          {card.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="rounded border border-[var(--hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]"
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between border-t border-[var(--hairline)] pt-2.5">
        <span
          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
            card.reportStatus === "VERIFIED"
              ? "bg-[var(--ink-primary)] text-white"
              : card.reportStatus === "REJECTED"
                ? "border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                : "border border-[var(--hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
          }`}
        >
          {card.reportStatus}
        </span>
        <span className="font-mono text-[11px] text-[var(--ink-muted)]">
          rev:{card.revisionCount} · {card.commentCount} msg
        </span>
      </div>
    </article>
  );
}

function DroppableColumn({
  column,
  onSelectCard,
}: {
  column: KanbanColumnItem;
  onSelectCard: (id: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.title });
  const isReview = column.title === "Review";

  return (
    <div
      ref={setNodeRef}
      className={`flex min-h-[120px] flex-col gap-3 rounded-lg p-2 transition-colors md:min-h-[420px] ${
        isOver ? "bg-[var(--bg-subtle)]" : ""
      }`}
    >
      <div
        className={`flex items-center justify-between px-1 pb-2.5 ${
          isReview
            ? "border-b-2 border-[var(--accent)]"
            : "border-b border-[var(--hairline-strong)]"
        }`}
      >
        <span className="text-xs font-semibold uppercase tracking-wider">
          {column.title}
        </span>
        <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--ink-secondary)]">
          {column.cards.length}
        </span>
      </div>

      <div className="flex flex-col gap-2.5">
        {column.cards.map((card) => (
          <DraggableCard
            key={card.id}
            card={card}
            onSelect={onSelectCard}
          />
        ))}
      </div>
    </div>
  );
}

export function KanbanBoard({
  boardId,
  initialColumns,
  onSwitchTab,
}: KanbanBoardProps) {
  const router = useRouter();
  const [columns, setColumns] = useState<KanbanColumnItem[]>(initialColumns);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [gateAlert, setGateAlert] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newColumn, setNewColumn] = useState<string>("To Do");
  const [newPriority, setNewPriority] = useState<
    "LOW" | "MEDIUM" | "HIGH" | "URGENT"
  >("MEDIUM");
  const [newTags, setNewTags] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!createOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !creating) {
        setCreateOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [createOpen, creating]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  async function refreshBoard() {
    const res = await fetch(`/api/boards/${boardId}`);
    if (!res.ok) return;
    const body = (await res.json()) as {
      data?: {
        board: {
          columns: Array<{
            id: string;
            title: string;
            order: number;
            cards: Array<{
              id: string;
              title: string;
              description: string;
              priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
              tags: string[];
              reportStatus: "NONE" | "CLAIMED" | "VERIFIED" | "REJECTED";
              revisionCount: number;
              uiAnnotations: Array<{ id: string }>;
              _count: { comments: number };
            }>;
          }>;
        };
      };
    };
    if (body.data?.board) {
      setColumns(
        body.data.board.columns.map((c) => ({
          id: c.id,
          title: c.title,
          order: c.order,
          cards: c.cards.map((card) => ({
            id: card.id,
            title: card.title,
            description: card.description,
            priority: card.priority,
            tags: card.tags,
            reportStatus: card.reportStatus,
            revisionCount: card.revisionCount,
            openPinCount: card.uiAnnotations.length,
            commentCount: card._count.comments,
          })),
        }))
      );
    }
    router.refresh();
  }

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;
    const cardId = String(active.id);
    const targetColumnTitle = String(over.id);

    const sourceCol = columns.find((col) =>
      col.cards.some((c) => c.id === cardId)
    );
    if (!sourceCol || sourceCol.title === targetColumnTitle) return;

    setGateAlert(null);
    const res = await fetch(`/api/cards/${cardId}/move`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetColumn: targetColumnTitle }),
    });

    const body = (await res.json()) as { error?: string; code?: string };
    if (!res.ok) {
      setGateAlert(
        `${body.code ?? "REVIEW_GATE"}: ${body.error ?? "Perpindahan ditolak oleh Review Gate."}`
      );
      return;
    }

    await refreshBoard();
  }

  async function handleCreateCard(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCreating(true);
    setGateAlert(null);

    try {
      const tags = newTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const res = await fetch(`/api/boards/${boardId}/cards`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle,
          description: newDescription,
          columnTitle: newColumn,
          priority: newPriority,
          tags,
        }),
      });
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        setGateAlert(body.error ?? "Gagal membuat kartu.");
        return;
      }

      setCreateOpen(false);
      setNewTitle("");
      setNewDescription("");
      setNewTags("");
      await refreshBoard();
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-[var(--ink-secondary)]">
          Seret kartu antar kolom atau klik kartu untuk membuka{" "}
          <strong>Card Task Dialog &amp; Review Gate</strong>.
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex h-10 shrink-0 items-center justify-center rounded-md bg-[var(--accent-cta)] px-4 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-cta-hover)]"
        >
          + Buat Kartu
        </button>
      </div>

      {gateAlert && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3 text-xs text-[var(--accent-ink)]"
        >
          <span>{gateAlert}</span>
          <button
            type="button"
            aria-label="Tutup peringatan"
            onClick={() => setGateAlert(null)}
            className="ml-4 font-semibold"
          >
            ✕
          </button>
        </div>
      )}

      <DndContext
        id={`kanban-dnd-${boardId}`}
        sensors={sensors}
        onDragEnd={(e) => void handleDragEnd(e)}
      >
        <div className="grid grid-cols-1 gap-4 overflow-x-auto md:grid-cols-3 xl:grid-cols-5">
          {columns.map((column) => (
            <DroppableColumn
              key={column.id}
              column={column}
              onSelectCard={(id) => setSelectedCardId(id)}
            />
          ))}
        </div>
      </DndContext>

      {selectedCardId && (
        <CardTaskDialog
          cardId={selectedCardId}
          onClose={() => setSelectedCardId(null)}
          onChanged={() => void refreshBoard()}
          onSwitchTab={onSwitchTab}
        />
      )}

      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-card-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !creating) {
              setCreateOpen(false);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-md rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)]">
            <div className="flex items-center justify-between border-b border-[var(--hairline)] px-6 py-4">
              <h3 id="create-card-title" className="text-base font-semibold">
                Buat Kartu Kanban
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
              onSubmit={handleCreateCard}
              className="flex flex-col gap-4 px-6 py-5"
            >
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="create-card-name"
                  className="text-xs font-medium uppercase tracking-wider text-[var(--ink-secondary)]"
                >
                  Judul Tugas
                </label>
                <input
                  id="create-card-name"
                  type="text"
                  required
                  minLength={2}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Implementasi Review Gate"
                  className="h-10 rounded-md border border-[var(--hairline)] px-3 text-sm outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="create-card-desc"
                  className="text-xs font-medium uppercase tracking-wider text-[var(--ink-secondary)]"
                >
                  Deskripsi
                </label>
                <textarea
                  id="create-card-desc"
                  rows={3}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  className="rounded-md border border-[var(--hairline)] p-3 text-sm outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="create-card-col"
                    className="text-xs font-medium uppercase tracking-wider text-[var(--ink-secondary)]"
                  >
                    Kolom Awal
                  </label>
                  <select
                    id="create-card-col"
                    value={newColumn}
                    onChange={(e) => setNewColumn(e.target.value)}
                    className="h-10 rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-2.5 text-sm outline-none focus:border-[var(--accent)]"
                  >
                    {FIXED_COLUMN_TITLES.filter(
                      (t) => t !== "Review" && t !== "Done"
                    ).map((col) => (
                      <option key={col} value={col}>
                        {col}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="create-card-priority"
                    className="text-xs font-medium uppercase tracking-wider text-[var(--ink-secondary)]"
                  >
                    Prioritas
                  </label>
                  <select
                    id="create-card-priority"
                    value={newPriority}
                    onChange={(e) =>
                      setNewPriority(
                        e.target.value as "LOW" | "MEDIUM" | "HIGH" | "URGENT"
                      )
                    }
                    className="h-10 rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-2.5 text-sm outline-none focus:border-[var(--accent)]"
                  >
                    <option value="LOW">LOW</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="HIGH">HIGH</option>
                    <option value="URGENT">URGENT</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="create-card-tags"
                  className="text-xs font-medium uppercase tracking-wider text-[var(--ink-secondary)]"
                >
                  Tags (pisahkan koma)
                </label>
                <input
                  id="create-card-tags"
                  type="text"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                  placeholder="review-gate, api, security"
                  className="h-10 rounded-md border border-[var(--hairline)] px-3 font-mono text-xs outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => setCreateOpen(false)}
                  className="inline-flex h-10 items-center rounded-md border border-[var(--hairline)] px-4 text-sm font-medium transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex h-10 items-center rounded-md bg-[var(--ink-primary)] px-4 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:opacity-50"
                >
                  {creating ? "Menyimpan..." : "Simpan Kartu"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
