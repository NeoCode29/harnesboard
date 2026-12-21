import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/LoginForm";
import { getSessionFromCookies } from "@/lib/auth/session";

const PILLARS = [
  {
    title: "Kanban & Review Gate",
    desc: "5 kolom tetap dengan checklist bukti Context Report sebelum Done.",
  },
  {
    title: "Living Context Hub",
    desc: "1 folder datar docs/context/ berversi otomatis dan deteksi OUTDATED.",
  },
  {
    title: "UI Studio Sandbox",
    desc: "Preview HTML+CSS terisolasi dengan Pin Revisi langsung ke To Do.",
  },
  {
    title: "Trace Log & PAT Zero Trust",
    desc: "Remote MCP /api/mcp dengan hash SHA-256 dan metrik A/B Testing.",
  },
] as const;

export default async function LoginPage() {
  const session = await getSessionFromCookies();
  if (session) {
    redirect("/");
  }

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-[1.1fr_0.9fr]">
      <aside className="hidden flex-col justify-between border-r border-[var(--hairline)] bg-[var(--bg-surface)] px-14 py-12 lg:flex">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-[var(--ink-primary)] text-sm font-semibold text-white">
            H
          </span>
          <span className="text-base font-semibold tracking-tight">
            HarnesBoard <span className="text-[var(--ink-muted)]">v2</span>
          </span>
        </div>

        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-[var(--accent-ink)]">
            Agentic Software Engineering
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">
            Jaga konsistensi kode tim manusia &amp; AI Agent.
          </h1>
          <div className="mt-10 grid grid-cols-2 gap-5">
            {PILLARS.map((item, idx) => (
              <div
                key={item.title}
                className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-5"
              >
                <span className="font-mono text-[11px] font-semibold text-[var(--accent-ink)]">
                  0{idx + 1}
                </span>
                <h2 className="mt-1.5 text-sm font-semibold">{item.title}</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>

        <p className="font-mono text-xs text-[var(--ink-muted)]">
          Remote MCP · Streamable HTTP · PAT SHA-256
        </p>
      </aside>

      <main className="flex items-center justify-center px-6 py-12 sm:px-8">
        <div className="w-full max-w-[400px]">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-[var(--ink-primary)] text-sm font-semibold text-white">
              H
            </span>
            <span className="text-base font-semibold tracking-tight">
              HarnesBoard <span className="text-[var(--ink-muted)]">v2</span>
            </span>
          </div>
          <div className="mb-6 border-b border-[var(--hairline)] pb-6">
            <p className="font-mono text-xs uppercase tracking-wider text-[var(--ink-muted)]">
              Autentikasi
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight">
              Masuk ke HarnesBoard
            </h2>
            <p className="mt-2 text-sm text-[var(--ink-secondary)]">
              Gunakan akun tim Anda untuk mengelola board, konteks, dan verifikasi review.
            </p>
          </div>
          <LoginForm />
        </div>
      </main>
    </div>
  );
}
