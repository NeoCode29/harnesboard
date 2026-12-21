"use client";

import { useEffect, useState } from "react";

interface TraceMetrics {
  contextAdherenceScore: number;
  verifiedReportCount: number;
  totalRevisions: number;
  reviewRejectCount: number;
  mcpCalls: { success: number; denied: number };
  uiPins: { open: number; resolved: number };
}

interface TraceLogRow {
  id: string;
  actorType: "AI" | "HUMAN";
  actorName: string;
  category: "MCP_CALL" | "CONTEXT_PULL" | "UI_PIN" | "CONTEXT_REPORT";
  action: string;
  status: string;
  score: number | null;
  retryCount: number | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  card: { id: string; title: string } | null;
}

interface TraceLogTabProps {
  boardId: string;
  onCountChange?: (count: number) => void;
}

export function TraceLogTab({ boardId, onCountChange }: TraceLogTabProps) {
  const [metrics, setMetrics] = useState<TraceMetrics | null>(null);
  const [logs, setLogs] = useState<TraceLogRow[]>([]);
  const [category, setCategory] = useState<string>("");
  const [status, setStatus] = useState<string>("");
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (category) params.set("category", category);
    if (status) params.set("status", status);
    const qs = params.toString();

    fetch(`/api/boards/${boardId}/trace-logs${qs ? `?${qs}` : ""}`)
      .then(async (res) => {
        const body = (await res.json()) as {
          data?: { metrics: TraceMetrics; logs: TraceLogRow[] };
          error?: string;
        };
        if (!active) return;
        if (!res.ok || !body.data) {
          setError(body.error ?? "Gagal memuat Trace Log.");
          return;
        }
        setMetrics(body.data.metrics);
        setLogs(body.data.logs);
        if (!category && !status) {
          onCountChange?.(body.data.logs.length);
        }
        setError(null);
      })
      .catch(() => {
        if (active) setError("Tidak dapat terhubung ke server.");
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      });

    return () => {
      active = false;
    };
  }, [boardId, category, status, reloadKey, onCountChange]);

  const hasFilter = Boolean(category || status);

  function statusBadgeClass(s: string): string {
    if (s === "VERIFIED" || s === "SUCCESS" || s === "RESOLVED") {
      return "bg-[var(--ink-primary)] text-white";
    }
    if (s === "REJECTED" || s === "DENIED" || s === "OPEN" || s === "OUTDATED") {
      return "border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)]";
    }
    return "border border-[var(--hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]";
  }

  return (
    <div className="flex flex-col gap-6">
      {error && (
        <div
          role="alert"
          className="rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3 text-xs text-[var(--accent-ink)]"
        >
          {error}
        </div>
      )}

      {/* 4 KPI Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-5">
          <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            Context Adherence
          </div>
          <div className="mt-2.5 text-3xl font-semibold tracking-tight">
            {metrics ? metrics.contextAdherenceScore : 0}
            <span className="text-[var(--accent-cta)]">%</span>
          </div>
          <div className="mt-1 text-xs text-[var(--ink-muted)]">
            Dari {metrics?.verifiedReportCount ?? 0} laporan diverifikasi
          </div>
        </div>

        <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-5">
          <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            Total Revisi
          </div>
          <div className="mt-2.5 text-3xl font-semibold tracking-tight">
            {metrics?.totalRevisions ?? 0}
          </div>
          <div className="mt-1 text-xs text-[var(--ink-muted)]">
            {metrics?.reviewRejectCount ?? 0} review reject ·{" "}
            {(metrics?.uiPins.open ?? 0) + (metrics?.uiPins.resolved ?? 0)} pin
            UI
          </div>
        </div>

        <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-5">
          <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            MCP Calls
          </div>
          <div className="mt-2.5 text-3xl font-semibold tracking-tight">
            {metrics?.mcpCalls.success ?? 0}{" "}
            <span className="text-base font-normal text-[var(--ink-muted)]">
              / {metrics?.mcpCalls.denied ?? 0}
            </span>
          </div>
          <div className="mt-1 text-xs text-[var(--ink-muted)]">
            Success vs Denied (403)
          </div>
        </div>

        <div className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-5">
          <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            UI Studio Pins
          </div>
          <div className="mt-2.5 text-3xl font-semibold tracking-tight">
            <span className="text-[var(--accent-cta)]">
              {metrics?.uiPins.open ?? 0}
            </span>{" "}
            <span className="text-base font-normal text-[var(--ink-muted)]">
              / {metrics?.uiPins.resolved ?? 0}
            </span>
          </div>
          <div className="mt-1 text-xs text-[var(--ink-muted)]">
            Open vs Resolved
          </div>
        </div>
      </div>

      {/* Filter Bar + Chronological Append-Only Table */}
      <section className="overflow-hidden rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hairline)] px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold">
                Audit Log Kronologis (Append-Only)
              </h2>
              <span className="rounded bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[10px] text-[var(--ink-secondary)]">
                {logs.length} log
              </span>
            </div>
            <p className="text-xs text-[var(--ink-muted)]">
              Rekaman otomatis aktivitas AI Agent &amp; Human Reviewer.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter kategori trace log"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-9 rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-2.5 font-mono text-xs outline-none focus:border-[var(--accent)]"
            >
              <option value="">Semua Kategori</option>
              <option value="MCP_CALL">MCP_CALL</option>
              <option value="CONTEXT_PULL">CONTEXT_PULL</option>
              <option value="UI_PIN">UI_PIN</option>
              <option value="CONTEXT_REPORT">CONTEXT_REPORT</option>
            </select>
            <select
              aria-label="Filter status trace log"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="h-9 rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-2.5 font-mono text-xs outline-none focus:border-[var(--accent)]"
            >
              <option value="">Semua Status</option>
              <option value="SUCCESS">SUCCESS</option>
              <option value="DENIED">DENIED</option>
              <option value="OUTDATED">OUTDATED</option>
              <option value="OPEN">OPEN</option>
              <option value="RESOLVED">RESOLVED</option>
              <option value="CLAIMED">CLAIMED</option>
              <option value="VERIFIED">VERIFIED</option>
              <option value="REJECTED">REJECTED</option>
            </select>
            {hasFilter && (
              <button
                type="button"
                onClick={() => {
                  setCategory("");
                  setStatus("");
                }}
                className="inline-flex h-9 items-center rounded-md border border-[var(--hairline)] px-3 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
              >
                Reset
              </button>
            )}
            <button
              type="button"
              disabled={refreshing}
              onClick={() => {
                setRefreshing(true);
                setReloadKey((k) => k + 1);
              }}
              className="inline-flex h-9 items-center rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-50"
            >
              {refreshing ? "Memuat..." : "Muat Ulang"}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-xs text-[var(--ink-muted)]">
            Memuat log aktivitas...
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center text-xs text-[var(--ink-muted)]">
            Belum ada catatan Trace Log untuk filter ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--hairline)] bg-[var(--bg-surface)] font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                  <th className="px-4 py-3">Waktu</th>
                  <th className="px-4 py-3">Kategori</th>
                  <th className="px-4 py-3">Pelaku</th>
                  <th className="px-4 py-3">Kartu</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Skor / Revisi</th>
                  <th className="px-4 py-3">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)]">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-[var(--bg-surface)]">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[var(--ink-muted)]">
                      {new Date(log.createdAt).toLocaleString("id-ID")}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px]">
                      {log.category}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="mr-1.5 rounded border border-[var(--hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px]">
                        {log.actorType}
                      </span>
                      <span className="font-medium">{log.actorName}</span>
                    </td>
                    <td className="max-w-[180px] truncate px-4 py-3 text-[var(--ink-secondary)]">
                      {log.card ? log.card.title : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${statusBadgeClass(log.status)}`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[var(--ink-secondary)]">
                      {log.score !== null ? `${log.score}%` : "—"}
                      {log.retryCount !== null ? ` · rev:${log.retryCount}` : ""}
                    </td>
                    <td className="max-w-[260px] truncate px-4 py-3 font-mono text-[11px] text-[var(--ink-muted)]">
                      {log.action}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
