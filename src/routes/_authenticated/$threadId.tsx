import { ChatWindow } from "@/components/rafiki/ChatWindow";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/$threadId")({
  component: ThreadPage,
});

function ThreadPage() {
  const { threadId } = Route.useParams();
  return <ChatWindow key={threadId} threadId={threadId} />;
}
