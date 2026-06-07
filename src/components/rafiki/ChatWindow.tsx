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
  PromptInputButton,
  PromptInputFooter,
  PromptInputHeader,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
  usePromptInputAttachments,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Button } from "@/components/ui/button";
import { deriveTitle, getThread, upsertThread } from "@/lib/chat-storage";
import {
  addMemory,
  buildMemoryContext,
  clearMemories,
  deleteMemory,
  extractMemories,
  loadMemories,
  parseMemoryCommand,
} from "@/lib/memory";
import { useSpeechRecognition } from "@/hooks/use-speech";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type FileUIPart, type UIMessage } from "ai";
import { Check, Copy, Mic, MicOff, Paperclip, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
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

  // Pass current memory snapshot with every request so server can inject it
  // into the system prompt. Resolved at send time => always fresh.
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        body: () => ({ memoryContext: buildMemoryContext() }),
        headers: async (): Promise<Record<string, string>> => {
          const { supabase } = await import("@/integrations/supabase/client");
          const { data } = await supabase.auth.getSession();
          const token = data.session?.access_token;
          return token ? { Authorization: `Bearer ${token}` } : {};
        },
      }),
    [],
  );

  const { messages, sendMessage, setMessages, status, error, stop } = useChat({
    id: threadId,
    messages: initialMessages,
    transport,
    onError: (err) => {
      console.error("[chat:error]", err);
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        toast.error("Please check your internet connection and try again.");
      } else if (/timeout|timed out/i.test(err.message)) {
        toast.error("The request took too long to complete. Please try again.");
      } else if (/network|fetch/i.test(err.message)) {
        toast.error("Your network appears to be slow. Please wait or try again.");
      } else {
        toast.error(err.message || "Something went wrong. Please try again later.");
      }
    },
    onFinish: ({ message }) => {
      // Auto-extract memories from the user's last message after a successful reply.
      const lastUser = [...messages, message].reverse().find((m) => m.role === "user");
      if (!lastUser) return;
      const text = lastUser.parts
        .map((p) => (p.type === "text" ? p.text : ""))
        .join(" ");
      const facts = extractMemories(text);
      let saved = 0;
      for (const f of facts) {
        if (addMemory(f)) saved++;
      }
      if (saved > 0) toast.success("I've remembered that for future conversations.");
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

  const isLoading = status === "submitted" || status === "streaming";
  const showEmpty = messages.length === 0;

  /** Append a local assistant message (used for memory commands — no API call). */
  const pushLocalAssistant = (text: string) => {
    const m: UIMessage = {
      id: "local_" + Math.random().toString(36).slice(2, 10),
      role: "assistant",
      parts: [{ type: "text", text }],
    };
    setMessages((prev) => [...prev, m]);
  };
  const pushLocalUser = (text: string) => {
    const m: UIMessage = {
      id: "local_" + Math.random().toString(36).slice(2, 10),
      role: "user",
      parts: [{ type: "text", text }],
    };
    setMessages((prev) => [...prev, m]);
  };

  /** Handle in-app memory commands locally, returning true if handled. */
  const handleMemoryCommand = (text: string): boolean => {
    const cmd = parseMemoryCommand(text);
    if (!cmd) return false;
    pushLocalUser(text);
    if (cmd.kind === "show") {
      const list = loadMemories();
      if (list.length === 0) {
        pushLocalAssistant("I don't have any saved memories about you yet. Tell me anything you'd like me to remember!");
      } else {
        pushLocalAssistant(
          "Here's what I remember about you:\n\n" +
            list.map((m, i) => `${i + 1}. ${m.content}`).join("\n"),
        );
      }
      return true;
    }
    if (cmd.kind === "clear") {
      clearMemories();
      pushLocalAssistant("Memory removed. I've cleared everything I knew about you.");
      return true;
    }
    if (cmd.kind === "forget") {
      const q = cmd.query.toLowerCase();
      const list = loadMemories();
      const match = list.find((m) => m.content.toLowerCase().includes(q));
      if (match) {
        deleteMemory(match.id);
        pushLocalAssistant(`Memory removed: "${match.content}"`);
      } else {
        pushLocalAssistant(`I couldn't find a memory matching "${cmd.query}".`);
      }
      return true;
    }
    if (cmd.kind === "update") {
      addMemory(cmd.query);
      pushLocalAssistant("Memory updated successfully.");
      return true;
    }
    return false;
  };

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
                const files = m.parts.filter(
                  (p): p is FileUIPart => p.type === "file",
                );
                return (
                  <Message key={m.id} from={m.role}>
                    {m.role === "assistant" ? (
                      <div className="flex w-full min-w-0 items-start gap-3">
                        <Logo size={28} className="mt-0.5 shrink-0" />
                        <div className="flex min-w-0 flex-1 flex-col">
                          <MessageContent className="rafiki-markdown prose prose-sm prose-neutral dark:prose-invert max-w-none">
                            {files.length > 0 && <AttachmentList files={files} />}
                            <MessageResponse>{text}</MessageResponse>
                          </MessageContent>
                          {text && <CopyAction text={text} />}
                        </div>
                      </div>
                    ) : (
                      <MessageContent className="group-[.is-user]:!bg-chat-user group-[.is-user]:!text-chat-user-foreground group-[.is-user]:shadow-glow">
                        {files.length > 0 && <AttachmentList files={files} />}
                        {text && <p className="whitespace-pre-wrap break-words">{text}</p>}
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
            accept="image/*,application/pdf,text/*,.md,.csv,.json,.doc,.docx,.txt"
            multiple
            maxFiles={4}
            maxFileSize={8 * 1024 * 1024}
            onError={(e) => toast.error(e.message)}
            className="rounded-2xl border border-border bg-card shadow-sm"
            onSubmit={async (message) => {
              const text = message.text.trim();
              const files = message.files ?? [];
              if ((!text && files.length === 0) || isLoading) return;

              if (typeof navigator !== "undefined" && !navigator.onLine) {
                toast.error("Please check your internet connection and try again.");
                return;
              }

              // Intercept memory commands locally — no API call needed.
              if (text && files.length === 0 && handleMemoryCommand(text)) {
                return;
              }

              await sendMessage({
                text: text || "Please read the attached file(s) and tell me what's in them.",
                files,
              });
            }}
          >
            <AttachmentsPreview />
            <PromptInputTextarea
              placeholder="Ask Rafiki anything — in any language…"
              autoFocus
            />
            <PromptInputFooter className="justify-between">
              <PromptInputTools>
                <AttachButton />
                <MicButton />
              </PromptInputTools>
              <PromptInputSubmit
                status={status}
                disabled={isLoading}
                onStop={stop}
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

function CopyAction({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success("Content copied successfully.");
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Couldn't copy to clipboard.");
    }
  };
  return (
    <div className="mt-1 flex">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onCopy}
        aria-label="Copy message text"
        className="h-7 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
      >
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}

function AttachmentList({ files }: { files: FileUIPart[] }) {
  return (
    <div className="not-prose mb-2 flex flex-wrap gap-2">
      {files.map((f, i) =>
        f.mediaType?.startsWith("image/") ? (
          <img
            key={i}
            src={f.url}
            alt={f.filename ?? "attachment"}
            className="max-h-56 rounded-lg border border-border object-cover"
          />
        ) : (
          <div
            key={i}
            className="rounded-md border border-border bg-muted/40 px-2 py-1 text-xs"
          >
            {f.filename ?? "file"}
          </div>
        ),
      )}
    </div>
  );
}

function AttachmentsPreview() {
  const a = usePromptInputAttachments();
  if (a.files.length === 0) return null;
  return (
    <PromptInputHeader>
      {a.files.map((f) => (
        <div
          key={f.id}
          className="group relative overflow-hidden rounded-md border border-border"
        >
          {f.mediaType?.startsWith("image/") ? (
            <img src={f.url} alt={f.filename} className="h-16 w-16 object-cover" />
          ) : (
            <div className="flex h-16 w-24 items-center justify-center px-2 text-xs">
              {f.filename}
            </div>
          )}
          <button
            type="button"
            onClick={() => a.remove(f.id)}
            aria-label="Remove attachment"
            className="absolute right-0.5 top-0.5 rounded-full bg-background/80 p-0.5 opacity-0 transition group-hover:opacity-100"
          >
            <X className="size-3" />
          </button>
        </div>
      ))}
    </PromptInputHeader>
  );
}

function AttachButton() {
  const a = usePromptInputAttachments();
  return (
    <PromptInputButton
      tooltip="Attach image or document"
      onClick={() => a.openFileDialog()}
      aria-label="Attach image or document"
    >
      <Paperclip className="size-4" />
    </PromptInputButton>
  );
}

function MicButton() {
  const { listening, interim, start, stop, supported } = useSpeechRecognition({
    onFinal: (text) => {
      const ta = document.querySelector<HTMLTextAreaElement>(
        'textarea[name="message"]',
      );
      if (!ta) return;
      const current = ta.value;
      const next = current ? `${current.trimEnd()} ${text}` : text;
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLTextAreaElement.prototype,
        "value",
      )?.set;
      setter?.call(ta, next);
      ta.dispatchEvent(new Event("input", { bubbles: true }));
      ta.focus();
    },
  });

  if (!supported) return null;

  return (
    <PromptInputButton
      tooltip={listening ? `Listening… ${interim}` : "Voice input"}
      onClick={() => (listening ? stop() : start())}
      aria-label={listening ? "Stop voice input" : "Start voice input"}
      className={listening ? "text-destructive" : ""}
    >
      {listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
    </PromptInputButton>
  );
}

function EmptyState({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-6 py-10 text-center">
      <Logo size={72} className="shadow-glow" />
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Rafiki AI — <span className="text-gradient-brand">Your warm AI friend</span>
        </h1>
        <p className="mx-auto max-w-md text-sm text-muted-foreground">
          I'm Rafiki — your warm, deeply-thinking AI friend. Ask me anything in any language,
          attach an image, or tap the mic to talk.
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
