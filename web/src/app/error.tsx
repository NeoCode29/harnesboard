"use client";

import Link from "next/link";
import { useEffect } from "react";

interface AppErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function AppErrorBoundary({ error, reset }: AppErrorProps) {
  useEffect(() => {
    console.error("[APP_ERROR_BOUNDARY]", error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-surface)] px-4 py-16">
      <div className="w-full max-w-md rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-8">
        <p className="font-mono text-xs uppercase tracking-wider text-[var(--accent-ink)]">
          Runtime Error
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
          Terjadi Kendala Saat Memuat Halaman
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
          Permintaan Anda tidak dapat diproses saat ini. Silakan coba muat ulang atau kembali ke Dashboard.
        </p>
        {error.digest ? (
          <p className="mt-3 rounded border border-[var(--hairline)] bg-[var(--bg-subtle)] px-3 py-1.5 font-mono text-xs text-[var(--ink-muted)]">
            Ref: {error.digest}
          </p>
        ) : null}
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-[var(--hairline)] pt-5">
          <button
            type="button"
            onClick={reset}
            className="inline-flex cursor-pointer items-center justify-center rounded-md bg-[var(--accent-cta)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-cta-hover)]"
          >
            Coba Lagi
          </button>
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-4 py-2 text-sm font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
          >
            Kembali ke Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
