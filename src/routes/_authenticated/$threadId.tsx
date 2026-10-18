import { ChatWindow } from "@/components/rafiki/ChatWindow";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/$threadId")({
  component: ThreadPage,
  head: ({ params }) => {
    const url = `https://rafikii-ai.lovable.app/${params.threadId}`;
    const title = "Chat with Rafiki AI — Your warm AI friend";
    const description =
      "Continue your conversation with Rafiki, a warm multilingual AI friend that remembers what matters to you.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
        { property: "og:url", content: url },
        { name: "robots", content: "noindex, follow" },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
});

function ThreadPage() {
  const { threadId } = Route.useParams();
  return <ChatWindow key={threadId} threadId={threadId} />;
}
