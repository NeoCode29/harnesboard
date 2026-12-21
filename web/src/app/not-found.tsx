import Link from "next/link";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-surface)] px-4 py-16">
      <div className="w-full max-w-md rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-8">
        <p className="font-mono text-xs uppercase tracking-wider text-[var(--accent-ink)]">
          404 · Not Found
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
          Halaman Tidak Ditemukan
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
          Board, kartu, atau halaman yang Anda cari tidak tersedia atau Anda tidak memiliki akses ke resource tersebut.
        </p>
        <div className="mt-6 flex items-center gap-3 border-t border-[var(--hairline)] pt-5">
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-md bg-[var(--accent-cta)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-cta-hover)]"
          >
            Kembali ke Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
