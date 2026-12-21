"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const body = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(body.error ?? "Gagal masuk. Periksa kembali kredensial Anda.");
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {error && (
        <div
          role="alert"
          className="rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3 text-sm text-[var(--accent-ink)]"
        >
          {error}
        </div>
      )}

      <div className="flex flex-col gap-2">
        <label htmlFor="email" className="text-xs font-medium uppercase tracking-wider text-[var(--ink-secondary)]">
          Email
        </label>
        <input
          id="email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="nama@perusahaan.id"
          className="h-10 rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-3.5 text-sm outline-none transition-colors focus:border-[var(--accent)]"
        />
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="password" className="text-xs font-medium uppercase tracking-wider text-[var(--ink-secondary)]">
          Password
        </label>
        <input
          id="password"
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          className="h-10 rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-3.5 text-sm outline-none transition-colors focus:border-[var(--accent)]"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="mt-1 inline-flex h-10 items-center justify-center rounded-md bg-[var(--ink-primary)] px-4 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? "Memverifikasi..." : "Masuk ke Workspace"}
      </button>

      <p className="border-t border-[var(--hairline)] pt-5 text-center text-sm text-[var(--ink-secondary)]">
        Belum punya akun?{" "}
        <Link href="/register" className="font-medium text-[var(--ink-primary)] underline underline-offset-4 hover:text-[var(--accent-ink)]">
          Daftar sekarang
        </Link>
      </p>
    </form>
  );
}
