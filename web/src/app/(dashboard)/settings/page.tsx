import { redirect } from "next/navigation";
import { AppHeader } from "@/components/layout/AppHeader";
import { PatManager } from "@/components/settings/PatManager";
import { getSessionFromCookies } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

export default async function SettingsPage() {
  const session = await getSessionFromCookies();
  if (!session) {
    redirect("/login");
  }

  const tokens = await prisma.personalAccessToken.findMany({
    where: { userId: session.sub },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      tokenHint: true,
      lastUsedAt: true,
      createdAt: true,
    },
  });

  const serializedTokens = tokens.map((t) => ({
    id: t.id,
    name: t.name,
    tokenHint: t.tokenHint,
    lastUsedAt: t.lastUsedAt ? t.lastUsedAt.toISOString() : null,
    createdAt: t.createdAt.toISOString(),
  }));

  return (
    <div className="min-h-screen bg-[var(--bg-surface)]">
      <AppHeader active="settings" email={session.email} />

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="mb-8">
          <p className="font-mono text-xs uppercase tracking-wider text-[var(--accent-ink)]">
            Keamanan &amp; Integrasi AI
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">
            Manajemen Personal Access Token
          </h1>
          <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
            Kelola token <span className="font-mono">hb_pat_...</span> untuk menghubungkan MCP Client di IDE dan CLI Harness v2 secara aman.
          </p>
        </div>

        <PatManager initialTokens={serializedTokens} />
      </main>
    </div>
  );
}
