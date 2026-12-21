"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BoardSettingsModal } from "@/components/boards/BoardSettingsModal";
import { LivingContextTab } from "@/components/context/LivingContextTab";
import { LogoutButton } from "@/components/dashboard/LogoutButton";
import {
  KanbanBoard,
  type KanbanColumnItem,
} from "@/components/kanban/KanbanBoard";
import { TraceLogTab } from "@/components/trace/TraceLogTab";
import { UiStudioTab } from "@/components/ui-studio/UiStudioTab";

type WorkspaceTab = "kanban" | "context" | "ui-studio" | "trace-log";

interface WorkspaceShellProps {
  boardId: string;
  boardTitle: string;
  boardDescription: string | null;
  boardRole: "OWNER" | "COLLABORATOR";
  memberCount: number;
  contextDocCount: number;
  uiPageCount: number;
  traceLogCount: number;
  columns: KanbanColumnItem[];
}

export function WorkspaceShell({
  boardId,
  boardTitle,
  boardDescription,
  boardRole,
  memberCount,
  contextDocCount,
  uiPageCount,
  traceLogCount,
  columns,
}: WorkspaceShellProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("kanban");
  const [liveBoardTitle, setLiveBoardTitle] = useState(boardTitle);
  const [liveBoardDescription, setLiveBoardDescription] =
    useState(boardDescription);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [liveContextCount, setLiveContextCount] = useState(contextDocCount);
  const [liveUiPageCount, setLiveUiPageCount] = useState(uiPageCount);
  const [liveTraceLogCount, setLiveTraceLogCount] = useState(traceLogCount);
  const totalCards = columns.reduce((sum, c) => sum + c.cards.length, 0);

  const tabs: Array<{ id: WorkspaceTab; label: string; count?: number }> = [
    {
      id: "kanban",
      label: "Kanban & Review Gate",
      count: totalCards,
    },
    { id: "context", label: "Living Context", count: liveContextCount },
    { id: "ui-studio", label: "UI Studio", count: liveUiPageCount },
    { id: "trace-log", label: "Trace Log", count: liveTraceLogCount },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg-surface)]">
      {/* Topbar */}
      <header className="border-b border-[var(--hairline)] bg-[var(--bg-canvas)]">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
            <Link
              href="/"
              aria-label="Kembali ke Daftar Board"
              className="flex shrink-0 items-center gap-2 font-semibold tracking-tight"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[var(--ink-primary)] text-xs font-semibold text-white">
                H
              </span>
              <span className="hidden md:inline">HarnesBoard</span>
            </Link>
            <span className="shrink-0 text-[var(--ink-muted)]">/</span>
            <h1
              title={liveBoardTitle}
              className="min-w-0 truncate text-sm font-semibold tracking-tight"
            >
              {liveBoardTitle}
            </h1>
            <span className="hidden shrink-0 rounded border border-[var(--hairline)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)] lg:inline-flex">
              {boardRole} · {memberCount} member
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2 text-xs sm:gap-3">
            <Link
              href="/"
              className="hidden whitespace-nowrap text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)] sm:inline"
            >
              Semua Board
            </Link>
            <Link
              href="/settings"
              className="inline-flex h-8 items-center whitespace-nowrap rounded-md border border-[var(--hairline)] px-2.5 font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
            >
              PAT<span className="hidden sm:inline">&nbsp;Settings</span>
            </Link>
            {boardRole === "OWNER" && (
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="inline-flex h-8 items-center whitespace-nowrap rounded-md border border-[var(--hairline)] px-2.5 font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
              >
                Pengaturan
              </button>
            )}
            <LogoutButton />
          </div>
        </div>

        {/* 4-Tab Bar */}
        <div
          role="tablist"
          aria-label="Navigasi Tab Workspace"
          className="mx-auto flex max-w-[1440px] gap-5 overflow-x-auto border-t border-[var(--hairline)] px-4 sm:gap-6 sm:px-6"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 whitespace-nowrap border-b-2 py-3 text-xs font-medium transition-colors ${
                  active
                    ? "border-[var(--accent)] text-[var(--ink-primary)]"
                    : "border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-muted)]">
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
        {activeTab === "kanban" && (
          <KanbanBoard
            boardId={boardId}
            initialColumns={columns}
            onSwitchTab={(t) => setActiveTab(t)}
          />
        )}

        {activeTab === "context" && (
          <LivingContextTab
            boardId={boardId}
            onCountChange={setLiveContextCount}
          />
        )}

        {activeTab === "ui-studio" && (
          <UiStudioTab boardId={boardId} onCountChange={setLiveUiPageCount} />
        )}

        {activeTab === "trace-log" && (
          <TraceLogTab boardId={boardId} onCountChange={setLiveTraceLogCount} />
        )}
      </main>

      {settingsOpen && (
        <BoardSettingsModal
          board={{
            id: boardId,
            title: liveBoardTitle,
            description: liveBoardDescription,
            totalCards,
            contextDocCount: liveContextCount,
            uiPageCount: liveUiPageCount,
            traceLogCount: liveTraceLogCount,
          }}
          onClose={() => setSettingsOpen(false)}
          onUpdated={(updated) => {
            setLiveBoardTitle(updated.title);
            setLiveBoardDescription(updated.description);
            setSettingsOpen(false);
            router.refresh();
          }}
          onDeleted={() => {
            setSettingsOpen(false);
            router.push("/");
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
