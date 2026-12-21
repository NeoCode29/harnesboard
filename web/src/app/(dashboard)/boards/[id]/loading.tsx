export default function BoardWorkspaceLoading() {
  const columns = ["Backlog", "To Do", "In Progress", "Review", "Done"];

  return (
    <div className="min-h-screen bg-[var(--bg-surface)]">
      <header className="border-b border-[var(--hairline)] bg-[var(--bg-canvas)]">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="h-7 w-7 animate-pulse rounded-md bg-[var(--bg-subtle)]" />
            <div className="h-4 w-40 animate-pulse rounded bg-[var(--bg-subtle)]" />
          </div>
          <div className="flex items-center gap-2">
            <div className="h-7 w-20 animate-pulse rounded bg-[var(--bg-subtle)]" />
            <div className="h-7 w-24 animate-pulse rounded bg-[var(--bg-subtle)]" />
          </div>
        </div>
        <div className="mx-auto flex max-w-7xl gap-6 border-t border-[var(--hairline)] px-4 py-3 sm:px-6">
          <div className="h-4 w-20 animate-pulse rounded bg-[var(--bg-subtle)]" />
          <div className="h-4 w-28 animate-pulse rounded bg-[var(--bg-subtle)]" />
          <div className="h-4 w-24 animate-pulse rounded bg-[var(--bg-subtle)]" />
          <div className="h-4 w-20 animate-pulse rounded bg-[var(--bg-subtle)]" />
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-5">
          {columns.map((col) => (
            <div
              key={col}
              className="rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] p-3"
            >
              <div className="mb-3 flex items-center justify-between border-b border-[var(--hairline)] pb-2">
                <div className="h-4 w-24 animate-pulse rounded bg-[var(--bg-subtle)]" />
                <div className="h-4 w-6 animate-pulse rounded bg-[var(--bg-subtle)]" />
              </div>
              <div className="space-y-2.5">
                <div className="h-20 animate-pulse rounded-md border border-[var(--hairline)] bg-[var(--bg-surface)]" />
                <div className="h-16 animate-pulse rounded-md border border-[var(--hairline)] bg-[var(--bg-surface)]" />
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
