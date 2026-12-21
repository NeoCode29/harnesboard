import { redirect } from "next/navigation";
import { BoardGrid } from "@/components/dashboard/BoardGrid";
import { AppHeader } from "@/components/layout/AppHeader";
import { getSessionFromCookies } from "@/lib/auth/session";
import { listAccessibleBoards } from "@/lib/services/board-service";

export default async function DashboardPage() {
  const session = await getSessionFromCookies();
  if (!session) {
    redirect("/login");
  }

  const boards = await listAccessibleBoards(session.sub);
  const serialized = boards.map((b) => ({
    id: b.id,
    title: b.title,
    description: b.description,
    isFavorite: b.isFavorite,
    role: b.role,
    members: b.members.map((m) => ({
      userId: m.userId,
      role: m.role,
      name: m.name,
      email: m.email,
    })),
    totalCards: b.totalCards,
    contextDocCount: b.contextDocCount,
    uiPageCount: b.uiPageCount,
    updatedAt: b.updatedAt.toISOString(),
  }));

  return (
    <div className="min-h-screen bg-[var(--bg-surface)]">
      <AppHeader active="boards" email={session.email} />

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <BoardGrid initialBoards={serialized} />
      </main>
    </div>
  );
}
