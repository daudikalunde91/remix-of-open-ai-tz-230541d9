import { newThreadId } from "@/lib/chat-storage";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

export const Route = createFileRoute("/_authenticated/")({
  component: Index,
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
