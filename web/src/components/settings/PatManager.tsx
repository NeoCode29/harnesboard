"use client";

import { useEffect, useState } from "react";

export interface PatListItem {
  id: string;
  name: string;
  tokenHint: string;
  lastUsedAt: string | null;
  createdAt: string;
}

interface PatManagerProps {
  initialTokens: PatListItem[];
}

export function PatManager({ initialTokens }: PatManagerProps) {
  const [tokens, setTokens] = useState<PatListItem[]>(initialTokens);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdRawToken, setCreatedRawToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState<PatListItem | null>(null);
  const [revoking, setRevoking] = useState(false);

  useEffect(() => {
    if (!confirmRevoke) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !revoking) {
        setConfirmRevoke(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [confirmRevoke, revoking]);

  async function handleCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setCreating(true);
    setCopied(false);

    try {
      const res = await fetch("/api/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });

      const body = (await res.json()) as {
        data?: { token: PatListItem; rawToken: string };
        error?: string;
      };

      if (!res.ok || !body.data) {
        setError(body.error ?? "Gagal membuat Personal Access Token.");
        return;
      }

      setTokens((prev) => [body.data!.token, ...prev]);
      setCreatedRawToken(body.data.rawToken);
      setName("");
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setCreating(false);
    }
  }

  async function handleCopy() {
    if (!createdRawToken) return;
    await navigator.clipboard.writeText(createdRawToken);
    setCopied(true);
  }

  async function handleRevoke() {
    if (!confirmRevoke) return;
    setRevoking(true);
    setError(null);

    try {
      const res = await fetch(`/api/tokens/${confirmRevoke.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        setError(body.error ?? "Gagal mencabut token.");
        return;
      }
      setTokens((prev) => prev.filter((t) => t.id !== confirmRevoke.id));
      setConfirmRevoke(null);
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setRevoking(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      {error && (
        <div
          role="alert"
          className="rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-4 py-3 text-sm text-[var(--accent-ink)]"
        >
          {error}
        </div>
      )}

      {/* Create PAT Card */}
      <section className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-6">
        <div className="mb-4">
          <h2 className="text-base font-semibold">Buat Personal Access Token Baru</h2>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Token digunakan untuk autentikasi Bearer pada Remote MCP (<span className="font-mono">/api/mcp</span>) dan CLI Harness lokal.
          </p>
        </div>

        <form onSubmit={handleCreate} className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: Antigravity MCP / Cursor IDE"
            aria-label="Nama Personal Access Token"
            className="h-10 min-h-10 w-full rounded-md border border-[var(--hairline)] bg-[var(--bg-canvas)] px-3.5 text-sm outline-none transition-colors focus:border-[var(--accent)] sm:flex-1"
          />
          <button
            type="submit"
            disabled={creating}
            className="inline-flex h-10 shrink-0 items-center justify-center rounded-md bg-[var(--accent-cta)] px-5 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-cta-hover)] disabled:opacity-50"
          >
            {creating ? "Membuat..." : "Generate PAT"}
          </button>
        </form>
      </section>

      {/* Active PAT List */}
      <section className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)]">
        <div className="flex items-center justify-between border-b border-[var(--hairline)] px-6 py-4">
          <h2 className="text-base font-semibold">Token Aktif ({tokens.length})</h2>
          <span className="font-mono text-xs text-[var(--ink-muted)]">SHA-256 Zero Trust</span>
        </div>

        {tokens.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium">Belum ada Personal Access Token</p>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">
              Buat token pertama Anda di atas untuk menghubungkan IDE AI Agent ke HarnesBoard v2.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--hairline)]">
            {tokens.map((t) => (
              <div
                key={t.id}
                className="flex flex-col justify-between gap-4 px-6 py-4 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold">{t.name}</span>
                    <span className="rounded border border-[var(--hairline)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-xs text-[var(--ink-secondary)]">
                      {t.tokenHint}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--ink-muted)]">
                    Dibuat: {new Date(t.createdAt).toLocaleString("id-ID")} · Terakhir dipakai:{" "}
                    {t.lastUsedAt ? new Date(t.lastUsedAt).toLocaleString("id-ID") : "Belum pernah"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmRevoke(t)}
                  className="inline-flex h-8 items-center justify-center rounded-md border border-[var(--hairline)] px-3 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
                >
                  Cabut Token
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* One-Time Raw Token Modal */}
      {createdRawToken && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pat-created-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-lg rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)]">
            <div className="flex items-center justify-between border-b border-[var(--hairline)] px-6 py-4">
              <h3 id="pat-created-title" className="text-base font-semibold">
                Salin Personal Access Token Anda
              </h3>
              <span className="rounded bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-xs font-medium text-[var(--accent-ink)]">
                TAMPIL SEKALI
              </span>
            </div>
            <div className="flex flex-col gap-4 px-6 py-5">
              <p className="text-sm text-[var(--ink-secondary)]">
                Simpan token ini sekarang. Demi keamanan <strong>Zero Trust</strong>, token asli tidak disimpan di database dan tidak dapat dilihat kembali setelah dialog ini ditutup.
              </p>
              <div className="flex items-center gap-2 rounded-md border border-[var(--hairline)] bg-[var(--bg-surface)] p-3">
                <code className="flex-1 break-all font-mono text-xs text-[var(--ink-primary)]">
                  {createdRawToken}
                </code>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex h-8 shrink-0 items-center rounded bg-[var(--ink-primary)] px-3 text-xs font-medium text-white hover:bg-zinc-800"
                >
                  {copied ? "Tersalin" : "Salin"}
                </button>
              </div>
            </div>
            <div className="flex justify-end border-t border-[var(--hairline)] px-6 py-3.5">
              <button
                type="button"
                onClick={() => setCreatedRawToken(null)}
                className="inline-flex h-9 items-center rounded-md bg-[var(--ink-primary)] px-4 text-sm font-medium text-white hover:bg-zinc-800"
              >
                Saya Sudah Menyimpannya
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Revoke Confirmation Modal */}
      {confirmRevoke && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pat-revoke-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !revoking) {
              setConfirmRevoke(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-md rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)]">
            <div className="flex items-center justify-between border-b border-[var(--hairline)] px-6 py-4">
              <h3 id="pat-revoke-title" className="text-base font-semibold">
                Cabut Personal Access Token?
              </h3>
              <span className="rounded bg-red-50 px-2 py-0.5 font-mono text-xs font-medium text-red-700">
                PERMANEN
              </span>
            </div>
            <div className="px-6 py-5 text-sm text-[var(--ink-secondary)]">
              Token <span className="font-mono font-medium text-[var(--ink-primary)]">{confirmRevoke.tokenHint}</span> ({confirmRevoke.name}) akan langsung tidak berlaku dan seluruh panggilan MCP memakai token ini akan ditolak (<span className="font-mono">401 Unauthorized</span>).
            </div>
            <div className="flex justify-end gap-2 border-t border-[var(--hairline)] px-6 py-3.5">
              <button
                type="button"
                disabled={revoking}
                onClick={() => setConfirmRevoke(null)}
                className="inline-flex h-9 items-center rounded-md border border-[var(--hairline)] px-4 text-sm font-medium hover:bg-[var(--bg-subtle)] disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={revoking}
                onClick={handleRevoke}
                className="inline-flex h-9 items-center rounded-md bg-red-600 px-4 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {revoking ? "Mencabut..." : "Ya, Cabut Token"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
