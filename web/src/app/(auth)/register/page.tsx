import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { getSessionFromCookies } from "@/lib/auth/session";

const STEPS = [
  {
    num: "01",
    title: "Buat Board & Undang Tim",
    desc: "Board baru otomatis memiliki 5 kolom tetap (Backlog → Done) dengan Living Context awal kosong.",
  },
  {
    num: "02",
    title: "Buat Personal Access Token",
    desc: "Hubungkan IDE AI Agent ke /api/mcp dan CLI Harness lokal tanpa mengekspos database.",
  },
  {
    num: "03",
    title: "Verifikasi Review Gate",
    desc: "Audit bukti file:line di kolom Review sebelum kartu dipindahkan ke Done.",
  },
] as const;

export default async function RegisterPage() {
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
            Onboarding 3 Langkah
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">
            Mulai kolaborasi AI-native yang terukur.
          </h1>
          <div className="mt-8 flex flex-col gap-4">
            {STEPS.map((step) => (
              <div
                key={step.num}
                className="flex gap-4 rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-5"
              >
                <span className="font-mono text-xs font-semibold text-[var(--accent-ink)]">
                  {step.num}
                </span>
                <div>
                  <h2 className="text-sm font-semibold">{step.title}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                    {step.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="font-mono text-xs text-[var(--ink-muted)]">
          Zero Trust · Separation of Duties · Traceable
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
              Registrasi Akun
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight">
              Buat Akun Baru
            </h2>
            <p className="mt-2 text-sm text-[var(--ink-secondary)]">
              Sesi login otomatis aktif setelah pendaftaran berhasil.
            </p>
          </div>
          <RegisterForm />
        </div>
      </main>
    </div>
  );
}
