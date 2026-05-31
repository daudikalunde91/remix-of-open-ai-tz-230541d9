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
import { deriveTitle, getThread, upsertThread } from "@/lib/chat-storage";
import {
  cancelSpeech,
  isSpeechSynthesisSupported,
  speak,
  useSpeechRecognition,
} from "@/hooks/use-speech";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type FileUIPart, type UIMessage } from "ai";
import {
  ImageIcon,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

const SUGGESTIONS = [
  "Nielezee kwa kina kuhusu akili bandia (AI).",
  "Help me draft a heartfelt birthday message for my best friend.",
  "Explain the difference between supervised and unsupervised learning.",
  "Nipe ushauri wa namna ya kujenga tabia ya kusoma kila siku.",
];

const SPEAK_KEY = "rafiki.speakReplies";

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

  // Speak toggle (persisted)
  const [speakReplies, setSpeakReplies] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    setSpeakReplies(window.localStorage.getItem(SPEAK_KEY) === "1");
  }, []);
  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(SPEAK_KEY, speakReplies ? "1" : "0");
    if (!speakReplies) cancelSpeech();
  }, [speakReplies]);

  // Speak finished assistant messages
  const lastSpokenId = useRef<string | null>(null);
  useEffect(() => {
    if (!speakReplies) return;
    if (status === "streaming" || status === "submitted") return;
    const last = messages[messages.length - 1];
    if (!last || last.role !== "assistant") return;
    if (lastSpokenId.current === last.id) return;
    const text = last.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
    if (text) {
      lastSpokenId.current = last.id;
      speak(text);
    }
  }, [messages, status, speakReplies]);

  useEffect(() => () => cancelSpeech(), []);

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
                const files = m.parts.filter(
                  (p): p is FileUIPart => p.type === "file",
                );
                return (
                  <Message key={m.id} from={m.role}>
                    {m.role === "assistant" ? (
                      <div className="flex items-start gap-3">
                        <Logo size={28} className="mt-0.5 shrink-0" />
                        <MessageContent className="prose prose-sm prose-neutral dark:prose-invert max-w-none">
                          {files.length > 0 && <AttachmentList files={files} />}
                          <MessageResponse>{text}</MessageResponse>
                        </MessageContent>
                      </div>
                    ) : (
                      <MessageContent className="group-[.is-user]:!bg-chat-user group-[.is-user]:!text-chat-user-foreground group-[.is-user]:shadow-glow">
                        {files.length > 0 && <AttachmentList files={files} />}
                        {text && <p className="whitespace-pre-wrap">{text}</p>}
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
            accept="image/*"
            multiple
            maxFiles={4}
            maxFileSize={8 * 1024 * 1024}
            onError={(e) => toast.error(e.message)}
            className="rounded-2xl border border-border bg-card shadow-sm"
            onSubmit={async (message) => {
              const text = message.text.trim();
              const files = message.files ?? [];
              if ((!text && files.length === 0) || isLoading) return;
              cancelSpeech();
              await sendMessage({ text: text || "What do you see?", files });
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
                <SpeakToggle
                  enabled={speakReplies}
                  onToggle={() => setSpeakReplies((v) => !v)}
                />
              </PromptInputTools>
              <PromptInputSubmit
                status={status}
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
      tooltip="Attach image"
      onClick={() => a.openFileDialog()}
      aria-label="Attach image"
    >
      <ImageIcon className="size-4" />
    </PromptInputButton>
  );
}

function MicButton() {
  // Push text into the textarea via the form's textarea ref
  const { listening, interim, start, stop, supported } = useSpeechRecognition({
    onFinal: (text) => {
      const ta = document.querySelector<HTMLTextAreaElement>(
        'textarea[name="message"]',
      );
      if (!ta) return;
      const current = ta.value;
      const next = current ? `${current.trimEnd()} ${text}` : text;
      // Set value + dispatch input so React picks it up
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

function SpeakToggle({
  enabled,
  onToggle,
}: {
  enabled: boolean;
  onToggle: () => void;
}) {
  if (!isSpeechSynthesisSupported()) return null;
  return (
    <PromptInputButton
      tooltip={enabled ? "Mute replies" : "Speak replies aloud"}
      onClick={onToggle}
      aria-label={enabled ? "Mute replies" : "Speak replies aloud"}
      className={enabled ? "text-primary" : ""}
    >
      {enabled ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
    </PromptInputButton>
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
