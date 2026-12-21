import Link from "next/link";
import { LogoutButton } from "@/components/dashboard/LogoutButton";

interface AppHeaderProps {
  active: "boards" | "settings";
  email: string;
}

export function AppHeader({ active, email }: AppHeaderProps) {
  return (
    <header className="border-b border-[var(--hairline)] bg-[var(--bg-canvas)]">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-4 sm:gap-6">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 font-semibold tracking-tight"
          >
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[var(--ink-primary)] text-xs font-semibold text-white">
              H
            </span>
            <span className="text-sm sm:text-base">HarnesBoard</span>
          </Link>

          <nav aria-label="Navigasi utama" className="flex items-center gap-4 text-sm sm:gap-5">
            <Link
              href="/"
              aria-current={active === "boards" ? "page" : undefined}
              className={
                active === "boards"
                  ? "inline-flex h-14 items-center whitespace-nowrap border-b-2 border-[var(--accent)] font-medium text-[var(--ink-primary)]"
                  : "inline-flex h-14 items-center whitespace-nowrap border-b-2 border-transparent text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)]"
              }
            >
              Boards
            </Link>
            <Link
              href="/settings"
              aria-current={active === "settings" ? "page" : undefined}
              className={
                active === "settings"
                  ? "inline-flex h-14 items-center whitespace-nowrap border-b-2 border-[var(--accent)] font-medium text-[var(--ink-primary)]"
                  : "inline-flex h-14 items-center whitespace-nowrap border-b-2 border-transparent text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)]"
              }
            >
              Settings<span className="hidden sm:inline">&nbsp;(PAT)</span>
            </Link>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <span className="hidden font-mono text-xs text-[var(--ink-muted)] md:inline">
            {email}
          </span>
          <LogoutButton />
        </div>
      </div>
    </header>
  );
}
