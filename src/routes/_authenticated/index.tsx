import { newThreadId } from "@/lib/chat-storage";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

export const Route = createFileRoute("/_authenticated/")({
  component: Index,
  head: () => {
    const url = "https://rafikii-ai.lovable.app/";
    const title = "Rafiki AI — Your warm AI friend";
    const description =
      "Start a new chat with Rafiki, a multilingual AI companion that listens, remembers, and explains things deeply.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
        { property: "og:url", content: url },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
});

function Index() {
  const navigate = useNavigate();
  useEffect(() => {
    const id = newThreadId();
    navigate({ to: "/$threadId", params: { threadId: id }, replace: true });
  }, [navigate]);

  return (
    <div className="flex h-full items-center justify-center">
      <div className="size-8 animate-pulse rounded-full bg-gradient-brand" />
    </div>
  );
}
