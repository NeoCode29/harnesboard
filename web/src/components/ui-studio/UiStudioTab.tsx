"use client";

import { useEffect, useRef, useState } from "react";
import { buildSandboxedSrcDoc } from "@/lib/sanitize-html";

interface BlockRect {
  posX: number;
  posY: number;
  width: number;
  height: number;
}

interface UiAnnotationItem extends BlockRect {
  id: string;
  comment: string;
  status: "OPEN" | "RESOLVED";
  author: { id: string; name: string };
  card: { id: string; title: string; column: { title: string } } | null;
}

interface UiPageItem {
  id: string;
  kind: "PAGE" | "TEMPLATE";
  title: string;
  path: string;
  description: string | null;
  status: string;
  htmlContent: string;
  cssContent: string;
  openPinCount: number;
  resolvedPinCount: number;
  annotations: UiAnnotationItem[];
}

interface UiStudioTabProps {
  boardId: string;
  onCountChange?: (count: number) => void;
}

type ViewportPreset = "desktop" | "tablet" | "mobile";
type StageHeightPreset = 560 | 960 | 1440;
type ZoomMode = "fit" | 0.5 | 0.75 | 1;

const VIEWPORT_OPTIONS: Array<{
  id: ViewportPreset;
  label: string;
  virtualWidth: number;
}> = [
  { id: "desktop", label: "Desktop · 1280px", virtualWidth: 1280 },
  { id: "tablet", label: "Tablet · 768px", virtualWidth: 768 },
  { id: "mobile", label: "Mobile · 390px", virtualWidth: 390 },
];

const STAGE_HEIGHT_OPTIONS: StageHeightPreset[] = [560, 960, 1440];
const ZOOM_OPTIONS: Array<{ id: ZoomMode; label: string }> = [
  { id: "fit", label: "Fit" },
  { id: 0.5, label: "50%" },
  { id: 0.75, label: "75%" },
  { id: 1, label: "100%" },
];

const DEFAULT_NEW_HTML =
  '<main style="padding:32px;font-family:sans-serif;">\n  <h1>Preview Halaman Baru</h1>\n  <p>HTML + CSS statis murni di dalam iframe sandbox.</p>\n</main>';

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val));
}

function round1(val: number) {
  return Number(val.toFixed(1));
}

export function UiStudioTab({ boardId, onCountChange }: UiStudioTabProps) {
  const [pages, setPages] = useState<UiPageItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Region block drawing state
  const [drawMode, setDrawMode] = useState<"idle" | "create" | "reselect-edit">(
    "idle"
  );
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(
    null
  );
  const [liveDragRect, setLiveDragRect] = useState<BlockRect | null>(null);
  const [draftBlock, setDraftBlock] = useState<BlockRect | null>(null);
  const [blockComment, setBlockComment] = useState("");
  const draftTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Selected / hovered / edit / delete annotation state
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<
    string | null
  >(null);
  const [hoveredAnnotationId, setHoveredAnnotationId] = useState<string | null>(
    null
  );
  const [editingAnnotationId, setEditingAnnotationId] = useState<string | null>(
    null
  );
  const [editComment, setEditComment] = useState("");
  const [editRect, setEditRect] = useState<BlockRect | null>(null);
  const [deleteAnnotationTarget, setDeleteAnnotationTarget] =
    useState<UiAnnotationItem | null>(null);

  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Preview viewport, auto-fit scale, fullscreen & scroll-safe stage height
  const [viewport, setViewport] = useState<ViewportPreset>("desktop");
  const [stageHeight, setStageHeight] = useState<StageHeightPreset>(960);
  const [zoomMode, setZoomMode] = useState<ZoomMode>("fit");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showFullscreenBlocks, setShowFullscreenBlocks] = useState(false);
  const [containerWidth, setContainerWidth] = useState<number>(840);
  const canvasViewportRef = useRef<HTMLDivElement | null>(null);

  // Page create / edit / delete modals
  const [pageModalMode, setPageModalMode] = useState<"create" | "edit" | null>(
    null
  );
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [newKind, setNewKind] = useState<"PAGE" | "TEMPLATE">("PAGE");
  const [newTitle, setNewTitle] = useState("");
  const [newPath, setNewPath] = useState("");
  const [newStatus, setNewStatus] = useState<"DRAFT" | "APPROVED">("DRAFT");
  const [newHtml, setNewHtml] = useState(DEFAULT_NEW_HTML);
  const [newCss, setNewCss] = useState("");

  function openCreatePageModal() {
    setNewKind("PAGE");
    setNewTitle("");
    setNewPath("");
    setNewStatus("DRAFT");
    setNewHtml(DEFAULT_NEW_HTML);
    setNewCss("");
    setPageModalMode("create");
  }

  function openEditPageModal(page: UiPageItem) {
    setNewKind(page.kind);
    setNewTitle(page.title);
    setNewPath(page.path);
    setNewStatus(page.status === "APPROVED" ? "APPROVED" : "DRAFT");
    setNewHtml(page.htmlContent);
    setNewCss(page.cssContent);
    setPageModalMode("edit");
  }

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape" || saving) return;
      if (deleteAnnotationTarget) {
        setDeleteAnnotationTarget(null);
      } else if (confirmDeleteOpen) {
        setConfirmDeleteOpen(false);
      } else if (pageModalMode) {
        setPageModalMode(null);
      } else if (drawMode !== "idle") {
        setDrawMode("idle");
        setDragStart(null);
        setLiveDragRect(null);
      } else if (draftBlock) {
        setDraftBlock(null);
        setBlockComment("");
      } else if (editingAnnotationId) {
        setEditingAnnotationId(null);
        setEditRect(null);
      } else if (isFullscreen) {
        setIsFullscreen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    pageModalMode,
    confirmDeleteOpen,
    deleteAnnotationTarget,
    drawMode,
    draftBlock,
    editingAnnotationId,
    isFullscreen,
    saving,
  ]);

  useEffect(() => {
    if (!isFullscreen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isFullscreen]);

  useEffect(() => {
    if (draftBlock && draftTextareaRef.current) {
      draftTextareaRef.current.focus();
    }
  }, [draftBlock]);

  async function reloadPages(preferId?: string | null) {
    const res = await fetch(`/api/boards/${boardId}/ui-pages`);
    const body = (await res.json()) as {
      data?: { pages: UiPageItem[] };
      error?: string;
    };
    if (!res.ok || !body.data) {
      setError(body.error ?? "Gagal memuat UI Studio.");
      return;
    }
    const list = body.data.pages;
    setPages(list);
    onCountChange?.(list.length);
    const target = preferId ?? selectedId ?? list[0]?.id ?? null;
    if (target && list.some((p) => p.id === target)) {
      setSelectedId(target);
    } else {
      setSelectedId(list[0]?.id ?? null);
    }
  }

  useEffect(() => {
    let active = true;
    fetch(`/api/boards/${boardId}/ui-pages`)
      .then(async (res) => {
        const body = (await res.json()) as {
          data?: { pages: UiPageItem[] };
          error?: string;
        };
        if (!active) return;
        if (!res.ok || !body.data) {
          setError(body.error ?? "Gagal memuat UI Studio.");
          return;
        }
        setPages(body.data.pages);
        onCountChange?.(body.data.pages.length);
        setSelectedId(body.data.pages[0]?.id ?? null);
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
  }, [boardId, onCountChange]);

  useEffect(() => {
    const el = canvasViewportRef.current;
    if (!el) return;

    function measure() {
      if (!el) return;
      // Subtract horizontal padding (p-3 = 12px * 2)
      const available = Math.max(240, el.clientWidth - 24);
      setContainerWidth(available);
    }

    measure();
    const rafId = window.requestAnimationFrame(measure);
    if (typeof ResizeObserver === "undefined") {
      return () => window.cancelAnimationFrame(rafId);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [selectedId, pages.length, isFullscreen, showFullscreenBlocks, draftBlock, editingAnnotationId]);

  const activePage = pages.find((p) => p.id === selectedId) ?? null;
  const activeViewport = VIEWPORT_OPTIONS.find((v) => v.id === viewport) ?? {
    id: "desktop" as const,
    label: "Desktop · 1280px",
    virtualWidth: 1280,
  };
  const activeScale =
    zoomMode === "fit"
      ? Math.min(1, containerWidth / activeViewport.virtualWidth)
      : zoomMode;
  const scalePercent = Math.round(activeScale * 100);

  function getRelativePoint(
    e: React.PointerEvent<HTMLDivElement>,
    el: HTMLDivElement
  ) {
    const rect = el.getBoundingClientRect();
    const x = clamp(((e.clientX - rect.left) / rect.width) * 100, 0, 100);
    const y = clamp(((e.clientY - rect.top) / rect.height) * 100, 0, 100);
    return { x: round1(x), y: round1(y) };
  }

  function handleCanvasPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (drawMode === "idle" || !activePage) return;
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getRelativePoint(e, e.currentTarget);
    setDragStart(pt);
    setLiveDragRect({ posX: pt.x, posY: pt.y, width: 0, height: 0 });
  }

  function handleCanvasPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragStart || drawMode === "idle") return;
    const pt = getRelativePoint(e, e.currentTarget);
    const posX = round1(Math.min(dragStart.x, pt.x));
    const posY = round1(Math.min(dragStart.y, pt.y));
    const width = round1(Math.abs(pt.x - dragStart.x));
    const height = round1(Math.abs(pt.y - dragStart.y));
    setLiveDragRect({ posX, posY, width, height });
  }

  function handleCanvasPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragStart || drawMode === "idle") return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const pt = getRelativePoint(e, e.currentTarget);
    const rawW = Math.abs(pt.x - dragStart.x);
    const rawH = Math.abs(pt.y - dragStart.y);

    let finalized: BlockRect;
    if (rawW < 1.5 && rawH < 1.5) {
      // Quick click fallback: create a sensible default region centered on click
      const defaultW = 22;
      const defaultH = 12;
      const posX = round1(clamp(pt.x - defaultW / 2, 0, 100 - defaultW));
      const posY = round1(clamp(pt.y - defaultH / 2, 0, 100 - defaultH));
      finalized = { posX, posY, width: defaultW, height: defaultH };
    } else {
      const width = round1(clamp(Math.max(rawW, 3), 1, 100));
      const height = round1(clamp(Math.max(rawH, 3), 1, 100));
      const posX = round1(clamp(Math.min(dragStart.x, pt.x), 0, 100 - width));
      const posY = round1(clamp(Math.min(dragStart.y, pt.y), 0, 100 - height));
      finalized = { posX, posY, width, height };
    }

    setDragStart(null);
    setLiveDragRect(null);

    if (drawMode === "create") {
      setDraftBlock(finalized);
      setDrawMode("idle");
    } else if (drawMode === "reselect-edit") {
      setEditRect(finalized);
      setDrawMode("idle");
    }
  }

  async function handleCreateBlock(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!activePage || !draftBlock || !blockComment.trim()) return;
    setSaving(true);
    setError(null);
    setToast(null);
    try {
      const res = await fetch(
        `/api/boards/${boardId}/ui-pages/${activePage.id}/annotations`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            posX: draftBlock.posX,
            posY: draftBlock.posY,
            width: draftBlock.width,
            height: draftBlock.height,
            comment: blockComment.trim(),
          }),
        }
      );
      const body = (await res.json()) as {
        data?: { annotation: UiAnnotationItem };
        error?: string;
      };
      if (!res.ok || !body.data) {
        setError(body.error ?? "Gagal membuat blok revisi.");
        return;
      }
      setDraftBlock(null);
      setBlockComment("");
      setDrawMode("idle");
      setSelectedAnnotationId(body.data.annotation.id);
      setToast(
        "Blok revisi dibuat — kartu otomatis ditambahkan ke kolom To Do!"
      );
      await reloadPages(activePage.id);
    } finally {
      setSaving(false);
    }
  }

  function startEditAnnotation(item: UiAnnotationItem) {
    setEditingAnnotationId(item.id);
    setEditComment(item.comment);
    setEditRect({
      posX: item.posX,
      posY: item.posY,
      width: item.width,
      height: item.height,
    });
    setSelectedAnnotationId(item.id);
    setDraftBlock(null);
    setDrawMode("idle");
  }

  async function handleSaveEditAnnotation(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!activePage || !editingAnnotationId || !editComment.trim()) return;
    setSaving(true);
    setError(null);
    setToast(null);
    try {
      const res = await fetch(`/api/annotations/${editingAnnotationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          comment: editComment.trim(),
          ...(editRect
            ? {
                posX: editRect.posX,
                posY: editRect.posY,
                width: editRect.width,
                height: editRect.height,
              }
            : {}),
        }),
      });
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        setError(body.error ?? "Gagal memperbarui blok revisi.");
        return;
      }
      setEditingAnnotationId(null);
      setEditRect(null);
      setDrawMode("idle");
      setToast("Blok revisi berhasil diperbarui.");
      await reloadPages(activePage.id);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteAnnotation() {
    if (!activePage || !deleteAnnotationTarget) return;
    setSaving(true);
    setError(null);
    setToast(null);
    try {
      const res = await fetch(`/api/annotations/${deleteAnnotationTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        setError(body.error ?? "Gagal menghapus blok revisi.");
        return;
      }
      if (selectedAnnotationId === deleteAnnotationTarget.id) {
        setSelectedAnnotationId(null);
      }
      if (editingAnnotationId === deleteAnnotationTarget.id) {
        setEditingAnnotationId(null);
        setEditRect(null);
      }
      setDeleteAnnotationTarget(null);
      setToast("Blok revisi berhasil dihapus.");
      await reloadPages(activePage.id);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(item: UiAnnotationItem) {
    if (!activePage) return;
    setSaving(true);
    setError(null);
    try {
      const nextStatus = item.status === "OPEN" ? "RESOLVED" : "OPEN";
      const res = await fetch(`/api/annotations/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        setError(body.error ?? "Gagal memperbarui status blok revisi.");
        return;
      }
      setToast(`Status blok revisi diubah menjadi ${nextStatus}.`);
      await reloadPages(activePage.id);
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitPageModal(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setToast(null);
    try {
      const isEdit = pageModalMode === "edit" && activePage;
      const url = isEdit
        ? `/api/boards/${boardId}/ui-pages/${activePage.id}`
        : `/api/boards/${boardId}/ui-pages`;
      const method = isEdit ? "PATCH" : "PUT";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: newKind,
          title: newTitle.trim(),
          path: newPath.trim(),
          status: newStatus,
          htmlContent: newHtml,
          cssContent: newCss,
        }),
      });
      const body = (await res.json()) as {
        data?: { page: { id: string } };
        error?: string;
      };
      if (!res.ok || !body.data) {
        setError(body.error ?? "Gagal menyimpan halaman UI Studio.");
        return;
      }
      setPageModalMode(null);
      setToast(
        isEdit
          ? "Perubahan halaman UI Studio berhasil disimpan."
          : "Halaman/Template UI Studio tersimpan."
      );
      await reloadPages(body.data.page.id);
    } finally {
      setSaving(false);
    }
  }

  async function handleTogglePageStatus() {
    if (!activePage) return;
    setSaving(true);
    setError(null);
    setToast(null);
    try {
      const nextStatus = activePage.status === "APPROVED" ? "DRAFT" : "APPROVED";
      const res = await fetch(
        `/api/boards/${boardId}/ui-pages/${activePage.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        setError(body.error ?? "Gagal memperbarui status halaman.");
        return;
      }
      setToast(
        nextStatus === "APPROVED"
          ? `Halaman "${activePage.title}" ditandai APPROVED.`
          : `Halaman "${activePage.title}" dikembalikan ke DRAFT.`
      );
      await reloadPages(activePage.id);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeletePage() {
    if (!activePage) return;
    setSaving(true);
    setError(null);
    setToast(null);
    try {
      const res = await fetch(
        `/api/boards/${boardId}/ui-pages/${activePage.id}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        setError(body.error ?? "Gagal menghapus halaman UI Studio.");
        return;
      }
      const deletedTitle = activePage.title;
      setConfirmDeleteOpen(false);
      setDrawMode("idle");
      setDraftBlock(null);
      setEditingAnnotationId(null);
      setSelectedAnnotationId(null);
      setToast(`Halaman "${deletedTitle}" dihapus.`);
      await reloadPages(null);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-12 text-center text-sm text-[var(--ink-muted)]">
        Memuat UI Studio Sandbox...
      </div>
    );
  }

  const pageItems = pages.filter((p) => p.kind === "PAGE");
  const templateItems = pages.filter((p) => p.kind === "TEMPLATE");
  const isDrawing = drawMode !== "idle";
  const rightSidebarVisible =
    !isFullscreen ||
    showFullscreenBlocks ||
    Boolean(draftBlock) ||
    Boolean(editingAnnotationId);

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
      {toast && (
        <div
          role="status"
          className="flex items-center justify-between rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-4 py-3 text-xs"
        >
          <span>{toast}</span>
          <button
            type="button"
            aria-label="Tutup notifikasi"
            onClick={() => setToast(null)}
            className="ml-4 inline-flex h-6 w-6 items-center justify-center rounded hover:bg-[var(--bg-subtle)]"
          >
            ✕
          </button>
        </div>
      )}

      {pages.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--hairline-strong)] bg-[var(--bg-canvas)] px-6 py-16 text-center">
          <h2 className="text-base font-semibold">UI Studio Masih Kosong</h2>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[var(--ink-secondary)]">
            Unggah preview HTML + CSS statis melalui tombol di bawah, tool MCP{" "}
            <span className="font-mono">push_ui_page</span>, atau{" "}
            <span className="font-mono">harness sync --ui</span>.
          </p>
          <button
            type="button"
            onClick={openCreatePageModal}
            className="mt-5 inline-flex h-10 items-center rounded-md bg-[var(--accent-cta)] px-5 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-cta-hover)]"
          >
            + Tambah Page / Template
          </button>
        </div>
      ) : (
        <div
          className={
            isFullscreen
              ? `fixed inset-0 z-40 grid overflow-hidden bg-[var(--bg-canvas)] ${
                  rightSidebarVisible
                    ? "grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px]"
                    : "grid-cols-1"
                }`
              : "grid grid-cols-1 overflow-hidden rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] xl:grid-cols-[240px_minmax(0,1fr)_320px]"
          }
        >
          {/* Left Page/Template List (hidden in fullscreen) */}
          {!isFullscreen && (
          <aside className="flex min-w-0 flex-col gap-5 border-b border-[var(--hairline)] bg-[var(--bg-surface)] p-4 xl:border-b-0 xl:border-r">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold">UI Studio</span>
              <button
                type="button"
                onClick={openCreatePageModal}
                className="inline-flex h-8 items-center rounded-md bg-[var(--ink-primary)] px-2.5 text-xs font-medium text-white transition-colors hover:bg-zinc-800"
              >
                + Baru
              </button>
            </div>

            <div>
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                PAGES ({pageItems.length})
              </div>
              <div className="flex flex-col gap-1">
                {pageItems.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(p.id);
                      setDraftBlock(null);
                      setDrawMode("idle");
                      setEditingAnnotationId(null);
                      setSelectedAnnotationId(null);
                    }}
                    className={`flex items-center justify-between rounded px-2.5 py-2 text-left text-xs ${
                      selectedId === p.id
                        ? "bg-[var(--bg-canvas)] font-semibold ring-1 ring-[var(--hairline)]"
                        : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      {p.status === "APPROVED" && (
                        <span
                          title="APPROVED"
                          className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600"
                        />
                      )}
                      <span className="truncate">{p.title}</span>
                    </span>
                    {p.openPinCount > 0 && (
                      <span className="ml-2 rounded bg-[var(--accent)] px-1.5 py-0.5 font-mono text-[10px] text-white">
                        {p.openPinCount}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                TEMPLATES ({templateItems.length})
              </div>
              <div className="flex flex-col gap-1">
                {templateItems.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(p.id);
                      setDraftBlock(null);
                      setDrawMode("idle");
                      setEditingAnnotationId(null);
                      setSelectedAnnotationId(null);
                    }}
                    className={`flex items-center justify-between rounded px-2.5 py-2 text-left text-xs ${
                      selectedId === p.id
                        ? "bg-[var(--bg-canvas)] font-semibold ring-1 ring-[var(--hairline)]"
                        : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      {p.status === "APPROVED" && (
                        <span
                          title="APPROVED"
                          className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600"
                        />
                      )}
                      <span className="truncate">{p.title}</span>
                    </span>
                    {p.openPinCount > 0 && (
                      <span className="ml-2 rounded bg-[var(--accent)] px-1.5 py-0.5 font-mono text-[10px] text-white">
                        {p.openPinCount}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </aside>
          )}

          {/* Center Isolated iframe Sandbox Canvas */}
          <div className="flex min-h-0 min-w-0 flex-col">
            {activePage && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold">
                      {activePage.title}
                    </span>
                    <span className="rounded border border-[var(--hairline)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">
                      {activePage.path}
                    </span>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleTogglePageStatus()}
                      title="Klik untuk mengubah status DRAFT / APPROVED"
                      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-medium transition-colors disabled:opacity-50 ${
                        activePage.status === "APPROVED"
                          ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          : "border-[var(--hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                      }`}
                    >
                      <span>{activePage.status === "APPROVED" ? "✓ APPROVED" : "DRAFT"}</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => openEditPageModal(activePage)}
                      className="inline-flex h-8 items-center rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] disabled:opacity-50"
                    >
                      Edit HTML/CSS
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setConfirmDeleteOpen(true)}
                      className="inline-flex h-8 items-center rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                    >
                      Hapus
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (isFullscreen) {
                          setIsFullscreen(false);
                        } else {
                          setIsFullscreen(true);
                          setShowFullscreenBlocks(false);
                        }
                      }}
                      className={`inline-flex h-8 items-center rounded-md border px-3 text-xs font-medium transition-colors ${
                        isFullscreen
                          ? "border-[var(--ink-primary)] bg-[var(--ink-primary)] text-white hover:bg-zinc-800"
                          : "border-[var(--hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                      }`}
                    >
                      {isFullscreen ? "Keluar Fullscreen" : "Fullscreen"}
                    </button>
                    {isFullscreen && (
                      <button
                        type="button"
                        onClick={() => setShowFullscreenBlocks((prev) => !prev)}
                        className={`inline-flex h-8 items-center rounded-md border px-3 text-xs font-medium transition-colors ${
                          rightSidebarVisible
                            ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                            : "border-[var(--hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                        }`}
                      >
                        Blok ({activePage.annotations.length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (drawMode === "create") {
                          setDrawMode("idle");
                          setDragStart(null);
                          setLiveDragRect(null);
                        } else {
                          setEditingAnnotationId(null);
                          setEditRect(null);
                          setDraftBlock(null);
                          setDrawMode("create");
                        }
                      }}
                      className={`inline-flex h-8 items-center rounded-md px-3 text-xs font-medium transition-colors ${
                        drawMode === "create"
                          ? "bg-[var(--accent-cta)] text-white hover:bg-[var(--accent-cta-hover)]"
                          : "border border-[var(--hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                      }`}
                    >
                      {drawMode === "create"
                        ? "Batal Blok Area"
                        : "+ Blok Area Revisi"}
                    </button>
                  </div>
                </div>

                {/* Viewport, Auto-Fit Zoom & Scroll-Safe Stage Height Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] bg-[var(--bg-surface)] px-4 py-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                      Viewport:
                    </span>
                    {VIEWPORT_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setViewport(opt.id)}
                        className={`rounded px-2 py-0.5 font-mono text-[10px] transition-colors ${
                          viewport === opt.id
                            ? "bg-[var(--ink-primary)] font-semibold text-white"
                            : "border border-[var(--hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1">
                      <span className="font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                        Zoom:
                      </span>
                      {ZOOM_OPTIONS.map((opt) => (
                        <button
                          key={String(opt.id)}
                          type="button"
                          onClick={() => setZoomMode(opt.id)}
                          className={`rounded px-2 py-0.5 font-mono text-[10px] transition-colors ${
                            zoomMode === opt.id
                              ? "bg-[var(--ink-primary)] font-semibold text-white"
                              : "border border-[var(--hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                          }`}
                        >
                          {opt.id === "fit" && zoomMode === "fit"
                            ? `Fit (${scalePercent}%)`
                            : opt.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                        Tinggi:
                      </span>
                      {STAGE_HEIGHT_OPTIONS.map((h) => (
                        <button
                          key={h}
                          type="button"
                          onClick={() => setStageHeight(h)}
                          className={`rounded px-2 py-0.5 font-mono text-[10px] transition-colors ${
                            stageHeight === h
                              ? "bg-[var(--ink-primary)] font-semibold text-white"
                              : "border border-[var(--hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                          }`}
                        >
                          {h}px
                        </button>
                      ))}
                    </div>
                    <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                      sandbox=&quot;&quot;
                    </span>
                  </div>
                </div>

                {isDrawing && (
                  <div className="flex items-center justify-between border-b border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-2 text-[11px] text-[var(--accent-ink)]">
                    <span>
                      {drawMode === "reselect-edit"
                        ? "Tarik (drag) pada preview untuk memindahkan / mengubah ukuran blok yang sedang diedit."
                        : "Tarik (drag) pada preview untuk memblok elemen yang perlu direvisi, atau klik untuk blok cepat."}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setDrawMode("idle");
                        setDragStart(null);
                        setLiveDragRect(null);
                      }}
                      className="ml-3 font-mono text-[10px] underline"
                    >
                      Esc
                    </button>
                  </div>
                )}

                <div
                  ref={canvasViewportRef}
                  className={`${
                    isFullscreen ? "min-h-0 flex-1" : "max-h-[640px]"
                  } w-full overflow-auto bg-[var(--bg-surface)] p-3`}
                >
                  <div
                    style={{
                      width: `${Math.round(activeViewport.virtualWidth * activeScale)}px`,
                      height: `${Math.round(stageHeight * activeScale)}px`,
                    }}
                    className="mx-auto shrink-0"
                  >
                    <div
                      style={{
                        width: `${activeViewport.virtualWidth}px`,
                        height: `${stageHeight}px`,
                        transform: `scale(${activeScale})`,
                        transformOrigin: "top left",
                      }}
                      className="relative overflow-hidden rounded border border-[var(--hairline)] bg-white shadow-xs"
                    >
                      <iframe
                        title={activePage.title}
                        sandbox=""
                        srcDoc={buildSandboxedSrcDoc(
                          activePage.htmlContent,
                          activePage.cssContent
                        )}
                        className="h-full w-full border-0 bg-white"
                      />

                  {/* Region Block Overlay Layer */}
                  <div
                    onPointerDown={handleCanvasPointerDown}
                    onPointerMove={handleCanvasPointerMove}
                    onPointerUp={handleCanvasPointerUp}
                    className={`absolute inset-0 select-none ${
                      isDrawing
                        ? "cursor-crosshair bg-black/5 touch-none"
                        : "pointer-events-none"
                    }`}
                  >
                    {/* Existing saved blocks */}
                    {activePage.annotations.map((item, idx) => {
                      const isEditingThis = editingAnnotationId === item.id;
                      const rect =
                        isEditingThis && editRect
                          ? editRect
                          : {
                              posX: item.posX,
                              posY: item.posY,
                              width: item.width,
                              height: item.height,
                            };
                      const isHighlighted =
                        selectedAnnotationId === item.id ||
                        hoveredAnnotationId === item.id ||
                        isEditingThis;

                      return (
                        <div
                          key={item.id}
                          role="button"
                          tabIndex={0}
                          aria-label={`Blok revisi #${idx + 1}: ${item.comment}`}
                          onClick={(e) => {
                            if (isDrawing) return;
                            e.stopPropagation();
                            setSelectedAnnotationId(item.id);
                            if (isFullscreen) setShowFullscreenBlocks(true);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedAnnotationId(item.id);
                            }
                          }}
                          onMouseEnter={() => setHoveredAnnotationId(item.id)}
                          onMouseLeave={() => setHoveredAnnotationId(null)}
                          style={{
                            left: `${rect.posX}%`,
                            top: `${rect.posY}%`,
                            width: `${rect.width}%`,
                            height: `${rect.height}%`,
                          }}
                          title={`#${idx + 1} (${item.status}) — ${item.comment}`}
                          className={`absolute rounded-sm transition-all ${
                            isDrawing
                              ? "pointer-events-none opacity-60"
                              : "pointer-events-auto cursor-pointer"
                          } ${
                            item.status === "OPEN"
                              ? isHighlighted
                                ? "border-2 border-[var(--accent-cta)] bg-orange-500/20 ring-2 ring-[var(--accent)]/40"
                                : "border-2 border-[var(--accent)] bg-orange-500/10 hover:bg-orange-500/18"
                              : isHighlighted
                                ? "border-2 border-dashed border-zinc-600 bg-zinc-500/15 ring-2 ring-zinc-400/40"
                                : "border border-dashed border-zinc-400 bg-zinc-500/5 hover:bg-zinc-500/10"
                          }`}
                        >
                          <span
                            className={`absolute -top-3 -left-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded px-1.5 font-mono text-[10px] font-semibold text-white shadow-sm ${
                              item.status === "OPEN"
                                ? isHighlighted
                                  ? "bg-[var(--accent-cta)]"
                                  : "bg-[var(--accent)]"
                                : "bg-[var(--ink-muted)]"
                            }`}
                          >
                            #{idx + 1}
                          </span>
                        </div>
                      );
                    })}

                    {/* Draft block preview (before saving) */}
                    {draftBlock && (
                      <div
                        style={{
                          left: `${draftBlock.posX}%`,
                          top: `${draftBlock.posY}%`,
                          width: `${draftBlock.width}%`,
                          height: `${draftBlock.height}%`,
                        }}
                        className="pointer-events-none absolute rounded-sm border-2 border-dashed border-[var(--accent-cta)] bg-orange-500/20"
                      >
                        <span className="absolute -top-3 -left-0.5 inline-flex h-5 items-center rounded bg-[var(--accent-cta)] px-1.5 font-mono text-[10px] font-semibold text-white shadow-sm">
                          Baru · {Math.round(draftBlock.width)}%×
                          {Math.round(draftBlock.height)}%
                        </span>
                      </div>
                    )}

                    {/* Live dragging rectangle */}
                    {liveDragRect &&
                      (liveDragRect.width > 0 || liveDragRect.height > 0) && (
                        <div
                          style={{
                            left: `${liveDragRect.posX}%`,
                            top: `${liveDragRect.posY}%`,
                            width: `${liveDragRect.width}%`,
                            height: `${liveDragRect.height}%`,
                          }}
                          className="pointer-events-none absolute rounded-sm border-2 border-[var(--accent-cta)] bg-orange-500/20"
                        >
                          <span className="absolute -top-5 left-0 rounded bg-[var(--ink-primary)] px-1.5 py-0.5 font-mono text-[10px] text-white">
                            {Math.round(liveDragRect.width)}% ×{" "}
                            {Math.round(liveDragRect.height)}%
                          </span>
                        </div>
                      )}
                  </div>
                  </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Right Revision Blocks Sidebar */}
          {rightSidebarVisible && (
          <aside className={`flex min-w-0 flex-col gap-4 border-t border-[var(--hairline)] bg-[var(--bg-surface)] p-4 xl:border-l xl:border-t-0 ${isFullscreen ? "overflow-y-auto" : ""}`}>
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
                Blok Revisi ({activePage?.annotations.length ?? 0})
              </span>
              <span className="font-mono text-[10px] text-[var(--accent-ink)]">
                Auto → To Do
              </span>
            </div>

            {draftBlock && (
              <form
                onSubmit={handleCreateBlock}
                className="flex flex-col gap-2.5 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[var(--accent-ink)]">
                    Blok Baru ({Math.round(draftBlock.posX)}%,{" "}
                    {Math.round(draftBlock.posY)}%) ·{" "}
                    {Math.round(draftBlock.width)}%×
                    {Math.round(draftBlock.height)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftBlock(null);
                      setDrawMode("create");
                    }}
                    className="font-mono text-[10px] text-[var(--accent-ink)] underline"
                  >
                    Ubah Area
                  </button>
                </div>
                <textarea
                  ref={draftTextareaRef}
                  rows={3}
                  required
                  value={blockComment}
                  onChange={(e) => setBlockComment(e.target.value)}
                  placeholder="Jelaskan revisi UI pada area yang diblok..."
                  className="rounded border border-[var(--accent-border)] bg-white p-2 text-xs outline-none focus:border-[var(--accent)]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftBlock(null);
                      setBlockComment("");
                    }}
                    className="inline-flex h-8 items-center rounded-md border border-[var(--hairline)] bg-white px-3 text-xs font-medium hover:bg-[var(--bg-subtle)]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex h-8 items-center rounded-md bg-[var(--accent-cta)] px-3 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-cta-hover)] disabled:opacity-50"
                  >
                    {saving ? "Menyimpan..." : "Simpan Blok"}
                  </button>
                </div>
              </form>
            )}

            <div className="flex flex-col gap-2.5">
              {activePage?.annotations.length === 0 && !draftBlock && (
                <p className="py-6 text-center text-xs text-[var(--ink-muted)]">
                  Belum ada blok revisi pada halaman ini. Klik{" "}
                  <span className="font-medium text-[var(--ink-secondary)]">
                    + Blok Area Revisi
                  </span>{" "}
                  untuk menandai area UI.
                </p>
              )}

              {activePage?.annotations.map((item, idx) => {
                const isSelected = selectedAnnotationId === item.id;
                const isEditing = editingAnnotationId === item.id;

                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedAnnotationId(item.id)}
                    onMouseEnter={() => setHoveredAnnotationId(item.id)}
                    onMouseLeave={() => setHoveredAnnotationId(null)}
                    className={`rounded-md border p-3 text-xs transition-colors ${
                      isSelected || isEditing
                        ? "border-[var(--accent)] bg-[var(--bg-canvas)] ring-1 ring-[var(--accent)]/30"
                        : "border-[var(--hairline)] bg-[var(--bg-canvas)] hover:border-[var(--hairline-strong)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold">
                        Blok #{idx + 1}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                          item.status === "OPEN"
                            ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                            : "bg-[var(--bg-subtle)] text-[var(--ink-muted)]"
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>

                    <div className="mt-1 font-mono text-[10px] text-[var(--ink-muted)]">
                      Area ({Math.round(isEditing && editRect ? editRect.posX : item.posX)}
                      %,{" "}
                      {Math.round(isEditing && editRect ? editRect.posY : item.posY)}
                      %) ·{" "}
                      {Math.round(isEditing && editRect ? editRect.width : item.width)}
                      %×
                      {Math.round(isEditing && editRect ? editRect.height : item.height)}
                      % · {item.author.name}
                    </div>

                    {isEditing ? (
                      <form
                        onSubmit={handleSaveEditAnnotation}
                        onClick={(e) => e.stopPropagation()}
                        className="mt-2.5 flex flex-col gap-2"
                      >
                        <textarea
                          rows={3}
                          required
                          value={editComment}
                          onChange={(e) => setEditComment(e.target.value)}
                          aria-label="Edit catatan revisi"
                          className="rounded border border-[var(--hairline)] bg-[var(--bg-surface)] p-2 text-xs outline-none focus:border-[var(--accent)]"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setDrawMode(
                                drawMode === "reselect-edit"
                                  ? "idle"
                                  : "reselect-edit"
                              )
                            }
                            className={`rounded border px-2 py-1 font-mono text-[10px] font-medium transition-colors ${
                              drawMode === "reselect-edit"
                                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                                : "border-[var(--hairline)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                            }`}
                          >
                            {drawMode === "reselect-edit"
                              ? "Tarik di Preview..."
                              : "Ubah Area di Canvas"}
                          </button>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => {
                                setEditingAnnotationId(null);
                                setEditRect(null);
                                setDrawMode("idle");
                              }}
                              className="inline-flex h-7 items-center rounded border border-[var(--hairline)] px-2.5 text-[11px] font-medium hover:bg-[var(--bg-subtle)]"
                            >
                              Batal
                            </button>
                            <button
                              type="submit"
                              disabled={saving}
                              className="inline-flex h-7 items-center rounded bg-[var(--accent-cta)] px-2.5 text-[11px] font-medium text-white hover:bg-[var(--accent-cta-hover)] disabled:opacity-50"
                            >
                              {saving ? "..." : "Simpan"}
                            </button>
                          </div>
                        </div>
                      </form>
                    ) : (
                      <>
                        <p className="mt-1.5 text-[var(--ink-secondary)]">
                          {item.comment}
                        </p>
                        {item.card && (
                          <div className="mt-2 rounded bg-[var(--bg-surface)] px-2 py-1 font-mono text-[10px] text-[var(--ink-muted)]">
                            Card: {item.card.column.title} ·{" "}
                            {item.card.id.slice(-6)}
                          </div>
                        )}
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5"
                        >
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => startEditAnnotation(item)}
                              className="rounded border border-[var(--hairline)] px-2 py-1 text-[11px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] disabled:opacity-50"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => setDeleteAnnotationTarget(item)}
                              className="rounded border border-[var(--hairline)] px-2 py-1 text-[11px] font-medium text-[var(--ink-secondary)] transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                            >
                              Hapus
                            </button>
                          </div>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleToggleStatus(item)}
                            className="rounded border border-[var(--hairline)] px-2.5 py-1 text-[11px] font-medium transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-50"
                          >
                            {item.status === "OPEN"
                              ? "Tandai RESOLVED"
                              : "Buka Lagi"}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>
          )}
        </div>
      )}

      {/* Create / Edit UI Page Modal */}
      {pageModalMode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="upsert-uipage-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) {
              setPageModalMode(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-2xl rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)]">
            <div className="flex items-center justify-between border-b border-[var(--hairline)] px-6 py-4">
              <h3 id="upsert-uipage-title" className="text-base font-semibold">
                {pageModalMode === "edit"
                  ? "Edit Halaman UI Studio"
                  : "Tambah / Update UI Studio Page"}
              </h3>
              <button
                type="button"
                aria-label="Tutup dialog"
                onClick={() => setPageModalMode(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-sm text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
              >
                ✕
              </button>
            </div>
            <form
              onSubmit={handleSubmitPageModal}
              className="flex flex-col gap-3.5 px-6 py-5"
            >
              <div className="grid grid-cols-3 gap-3">
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="uipage-kind"
                    className="text-[11px] font-medium uppercase text-[var(--ink-secondary)]"
                  >
                    Jenis
                  </label>
                  <select
                    id="uipage-kind"
                    value={newKind}
                    onChange={(e) =>
                      setNewKind(e.target.value as "PAGE" | "TEMPLATE")
                    }
                    className="h-10 rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-2.5 font-mono text-xs outline-none focus:border-[var(--accent)]"
                  >
                    <option value="PAGE">PAGE</option>
                    <option value="TEMPLATE">TEMPLATE</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="uipage-status"
                    className="text-[11px] font-medium uppercase text-[var(--ink-secondary)]"
                  >
                    Status
                  </label>
                  <select
                    id="uipage-status"
                    value={newStatus}
                    onChange={(e) =>
                      setNewStatus(e.target.value as "DRAFT" | "APPROVED")
                    }
                    className="h-10 rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-2.5 font-mono text-xs outline-none focus:border-[var(--accent)]"
                  >
                    <option value="DRAFT">DRAFT</option>
                    <option value="APPROVED">APPROVED</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="uipage-path"
                    className="text-[11px] font-medium uppercase text-[var(--ink-secondary)]"
                  >
                    Path Unik
                  </label>
                  <input
                    id="uipage-path"
                    type="text"
                    required
                    value={newPath}
                    onChange={(e) => setNewPath(e.target.value)}
                    placeholder="/login atau template-card"
                    className="h-10 rounded-md border border-[var(--hairline)] px-3 font-mono text-xs outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="uipage-title"
                  className="text-[11px] font-medium uppercase text-[var(--ink-secondary)]"
                >
                  Judul
                </label>
                <input
                  id="uipage-title"
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Halaman Login"
                  className="h-10 rounded-md border border-[var(--hairline)] px-3 text-sm outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="uipage-html"
                  className="text-[11px] font-medium uppercase text-[var(--ink-secondary)]"
                >
                  HTML Statis (tanpa &lt;script&gt;)
                </label>
                <textarea
                  id="uipage-html"
                  rows={6}
                  required
                  value={newHtml}
                  onChange={(e) => setNewHtml(e.target.value)}
                  className="rounded-md border border-[var(--hairline)] bg-[var(--bg-surface)] p-2.5 font-mono text-xs outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="uipage-css"
                  className="text-[11px] font-medium uppercase text-[var(--ink-secondary)]"
                >
                  CSS Tambahan (Opsional)
                </label>
                <textarea
                  id="uipage-css"
                  rows={3}
                  value={newCss}
                  onChange={(e) => setNewCss(e.target.value)}
                  className="rounded-md border border-[var(--hairline)] bg-[var(--bg-surface)] p-2.5 font-mono text-xs outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setPageModalMode(null)}
                  className="inline-flex h-10 items-center rounded-md border border-[var(--hairline)] px-4 text-sm font-medium transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-10 items-center rounded-md bg-[var(--accent-cta)] px-4 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-cta-hover)] disabled:opacity-50"
                >
                  {saving
                    ? "Menyimpan..."
                    : pageModalMode === "edit"
                      ? "Simpan Perubahan"
                      : "Simpan Preview"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete UI Page Confirmation Modal */}
      {confirmDeleteOpen && activePage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-uipage-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) {
              setConfirmDeleteOpen(false);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-md rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)]">
            <div className="flex items-center justify-between border-b border-[var(--hairline)] px-6 py-4">
              <h3 id="delete-uipage-title" className="text-base font-semibold">
                Hapus Halaman UI Studio?
              </h3>
              <span className="rounded bg-red-50 px-2 py-0.5 font-mono text-xs font-medium text-red-700">
                PERMANEN
              </span>
            </div>
            <div className="px-6 py-5 text-sm text-[var(--ink-secondary)]">
              Preview{" "}
              <span className="font-medium text-[var(--ink-primary)]">
                {activePage.title}
              </span>{" "}
              (<span className="font-mono">{activePage.path}</span>) beserta
              seluruh blok revisinya akan dihapus secara permanen dari UI
              Studio.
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
                onClick={() => void handleDeletePage()}
                className="inline-flex h-9 items-center rounded-md bg-red-600 px-4 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50"
              >
                {saving ? "Menghapus..." : "Ya, Hapus Halaman"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Annotation Confirmation Modal */}
      {deleteAnnotationTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-annotation-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) {
              setDeleteAnnotationTarget(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-md rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)]">
            <div className="flex items-center justify-between border-b border-[var(--hairline)] px-6 py-4">
              <h3
                id="delete-annotation-title"
                className="text-base font-semibold"
              >
                Hapus Blok Revisi?
              </h3>
              <span className="rounded bg-red-50 px-2 py-0.5 font-mono text-xs font-medium text-red-700">
                PERMANEN
              </span>
            </div>
            <div className="px-6 py-5 text-sm text-[var(--ink-secondary)]">
              <p>
                Blok revisi pada area{" "}
                <span className="font-mono text-[var(--ink-primary)]">
                  ({Math.round(deleteAnnotationTarget.posX)}%,{" "}
                  {Math.round(deleteAnnotationTarget.posY)}%) ·{" "}
                  {Math.round(deleteAnnotationTarget.width)}%×
                  {Math.round(deleteAnnotationTarget.height)}%
                </span>{" "}
                akan dihapus secara permanen.
              </p>
              <p className="mt-2 rounded border border-[var(--hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs italic text-[var(--ink-secondary)]">
                &ldquo;{deleteAnnotationTarget.comment}&rdquo;
              </p>
            </div>
            <div className="flex justify-end gap-2 border-t border-[var(--hairline)] px-6 py-3.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => setDeleteAnnotationTarget(null)}
                className="inline-flex h-9 items-center rounded-md border border-[var(--hairline)] px-4 text-sm font-medium transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleDeleteAnnotation()}
                className="inline-flex h-9 items-center rounded-md bg-red-600 px-4 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50"
              >
                {saving ? "Menghapus..." : "Ya, Hapus Blok"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
