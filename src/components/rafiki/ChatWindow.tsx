import { Logo } from "@/components/rafiki/Logo";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import {
  Message,
  MessageContent,
  MessageResponse,
} from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { deriveTitle, getThread, upsertThread } from "@/lib/chat-storage";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";

const SUGGESTIONS = [
  "Nielezee kwa kina kuhusu akili bandia (AI).",
  "Help me draft a heartfelt birthday message for my best friend.",
  "Explain the difference between supervised and unsupervised learning.",
  "Nipe ushauri wa namna ya kujenga tabia ya kusoma kila siku.",
];

export function ChatWindow({ threadId }: { threadId: string }) {
  const initialMessages = useMemo<UIMessage[]>(() => {
    return getThread(threadId)?.messages ?? [];
  }, [threadId]);

  const transport = useMemo(() => new DefaultChatTransport({ api: "/api/chat" }), []);

  const { messages, sendMessage, status, error, stop } = useChat({
    id: threadId,
    messages: initialMessages,
    transport,
    onError: (err) => {
      console.error(err);
      toast.error(err.message || "Something went wrong. Please try again.");
    },
  });

  // Persist on every message change
  useEffect(() => {
    if (messages.length === 0) return;
    upsertThread({
      id: threadId,
      title: deriveTitle(messages),
      updatedAt: Date.now(),
      messages,
    });
  }, [messages, threadId]);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    textareaRef.current?.focus();
  }, [threadId, status]);

  const isLoading = status === "submitted" || status === "streaming";
  const showEmpty = messages.length === 0;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Conversation className="flex-1">
        <ConversationContent className="mx-auto w-full max-w-3xl px-4 py-6">
          {showEmpty ? (
            <EmptyState onPick={(text) => sendMessage({ text })} />
          ) : (
            <div className="flex flex-col gap-6">
              {messages.map((m) => {
                const text = m.parts
                  .map((p) => (p.type === "text" ? p.text : ""))
                  .join("");
                return (
                  <Message key={m.id} from={m.role}>
                    {m.role === "assistant" ? (
                      <div className="flex items-start gap-3">
                        <Logo size={28} className="mt-0.5 shrink-0" />
                        <MessageContent className="prose prose-sm prose-neutral dark:prose-invert max-w-none">
                          <MessageResponse>{text}</MessageResponse>
                        </MessageContent>
                      </div>
                    ) : (
                      <MessageContent className="group-[.is-user]:!bg-chat-user group-[.is-user]:!text-chat-user-foreground group-[.is-user]:shadow-glow">
                        <p className="whitespace-pre-wrap">{text}</p>
                      </MessageContent>
                    )}
                  </Message>
                );
              })}
              {status === "submitted" && (
                <Message from="assistant">
                  <div className="flex items-center gap-3">
                    <Logo size={28} className="shrink-0" />
                    <Shimmer>Rafiki is thinking…</Shimmer>
                  </div>
                </Message>
              )}
              {error && (
                <p className="text-sm text-destructive">
                  {error.message || "Something went wrong."}
                </p>
              )}
            </div>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="border-t border-border bg-background/80 backdrop-blur">
        <div className="mx-auto w-full max-w-3xl px-4 py-4">
          <PromptInput
            className="rounded-2xl border border-border bg-card shadow-sm"
            onSubmit={async (message) => {
              const text = message.text.trim();
              if (!text || isLoading) return;
              await sendMessage({ text });
            }}
          >
            <PromptInputTextarea
              ref={textareaRef}
              placeholder="Ask Rafiki anything — in any language…"
              autoFocus
            />
            <PromptInputFooter className="justify-end">
              <PromptInputSubmit
                status={status}
                onStop={stop}
                disabled={!isLoading && status !== "ready"}
                className="bg-gradient-brand text-primary-foreground"
              />
            </PromptInputFooter>
          </PromptInput>
          <p className="mt-2 text-center text-[11px] text-muted-foreground">
            Rafiki can make mistakes. Be kind, double-check important info.
          </p>
        </div>
      </div>
    </div>
  );
}

function EmptyState({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-6 py-10 text-center">
      <Logo size={72} className="shadow-glow" />
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Karibu, <span className="text-gradient-brand">rafiki</span>.
        </h1>
        <p className="mx-auto max-w-md text-sm text-muted-foreground">
          I'm Rafiki — your warm, deeply-thinking AI friend. Ask me anything in any language and
          I'll give you a thoughtful, well-formatted answer.
        </p>
      </div>
      <div className="mt-2 grid w-full max-w-2xl gap-2 sm:grid-cols-2">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onPick(s)}
            className="rounded-xl border border-border bg-card p-3 text-left text-sm text-foreground/90 transition hover:border-primary/40 hover:bg-accent/40 hover:shadow-glow"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
