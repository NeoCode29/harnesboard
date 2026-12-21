import { notFound, redirect } from "next/navigation";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";
import { getSessionFromCookies } from "@/lib/auth/session";
import { AppError } from "@/lib/http";
import { getBoardDetail } from "@/lib/services/board-service";

interface BoardPageProps {
  params: Promise<{ id: string }>;
}

export default async function BoardWorkspacePage({ params }: BoardPageProps) {
  const session = await getSessionFromCookies();
  if (!session) {
    redirect("/login");
  }

  const { id } = await params;

  let board: Awaited<ReturnType<typeof getBoardDetail>>;
  try {
    board = await getBoardDetail(id, {
      user: {
        id: session.sub,
        email: session.email,
        name: session.name,
        avatarUrl: null,
      },
      authMethod: "SESSION",
    });
  } catch (err) {
    if (err instanceof AppError && (err.status === 404 || err.status === 403)) {
      notFound();
    }
    throw err;
  }

  const columns = board.columns.map((c) => ({
    id: c.id,
    title: c.title,
    order: c.order,
    cards: c.cards.map((card) => ({
      id: card.id,
      title: card.title,
      description: card.description,
      priority: card.priority,
      tags: card.tags,
      reportStatus: card.reportStatus,
      revisionCount: card.revisionCount,
      openPinCount: card.uiAnnotations.length,
      commentCount: card._count.comments,
    })),
  }));

  return (
    <WorkspaceShell
      boardId={board.id}
      boardTitle={board.title}
      boardDescription={board.description}
      boardRole={board.currentUserRole}
      memberCount={board.members.length}
      contextDocCount={board._count.contextDocs}
      uiPageCount={board._count.uiPages}
      traceLogCount={board._count.traceLogs}
      columns={columns}
    />
  );
}
