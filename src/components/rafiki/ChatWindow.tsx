import { Logo } from "@/components/rafiki/Logo";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { deriveTitle, getThread, upsertThread } from "@/lib/chat-storage";
import {
  addMemory,
  clearMemories,
  deleteMemory,
  extractMemories,
  loadMemories,
  parseMemoryCommand,
  refreshMemories,
  updateMemory,
} from "@/lib/memory";
import { useSpeechRecognition, speak, cancelSpeech } from "@/hooks/use-speech";
import { accountName } from "@/lib/memory-rules";
import { safeSourceUrl } from "@/lib/web-search";
import { needsImageReferences } from "@/lib/image-references";
import { ImageReferences } from "./ImageReferences";
import { requestScreenStream } from "@/lib/screen-share";
import { supabase } from "@/integrations/supabase/client";
import { useChat } from "@ai-sdk/react";
import { extractQuiz } from "@/lib/quiz";
import { QuizCard } from "./QuizCard";
import { VoiceControls } from "./VoiceControls";
import { DefaultChatTransport, type FileUIPart, type UIMessage } from "ai";
import {
  Camera,
  Check,
  Copy,
  Download,
  FileText,
  Globe,
  Image as ImageIcon,
  Mic,
  MicOff,
  MonitorUp,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Send,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

// Detects image-generation requests in English, Swahili and French.
// Matches both verb forms ("tengeneza picha ya...", "draw an image of...")
// and bare noun forms ("picha ya mawingu", "an image of clouds").
const IMAGE_INTENT_RE =
  /(generate|create|draw|make|paint|design|show|tengeneza|tengenezee|chora|umba|onyesha|nionyeshe|leta|taka|crée|creer|dessine|génère|genere|montre)\w*\s+(an?\s+|une\s+)?(image|picture|photo|picha|painting|art(work)?|logo|poster|banner|illustration)|\b(picha|image|picture|photo)\s+(ya|za|of)\b/i;

// Strips fake tool-call JSON the model sometimes emits (e.g. dalle.text2im blobs).
function stripImageToolJson(text: string): string {
  return text
    .replace(/\{[^{}]*"action"\s*:\s*"[^"]*(text2im|image_gen|generate_image)[^"]*"[^{}]*(\{[^{}]*\}[^{}]*)*\}/gi, "")
    .trim();
}

// The chat model can only read images and PDFs directly. Word docs and plain-text
// files are converted to text here before sending.
const isDocx = (f: File) =>
  f.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
  /\.docx$/i.test(f.name);
const isPlainTextFile = (f: File) =>
  f.type.startsWith("text/") || /\.(md|csv|json|txt|log)$/i.test(f.name);
const isNativeAttachment = (f: File) =>
  f.type.startsWith("image/") || f.type === "application/pdf";

async function extractFileText(file: File): Promise<string> {
  if (isDocx(file)) {
    const mammoth = await import("mammoth");
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    return result.value;
  }
  return file.text();
}

export function ChatWindow({ threadId }: { threadId: string }) {
  const initialMessages = useMemo<UIMessage[]>(() => getThread(threadId)?.messages ?? [], [threadId]);
  const [voiceMode, setVoiceMode] = useState(false);
  const [webSearch, setWebSearch] = useState(false);
  const [searching, setSearching] = useState(false);
  const searchRef = useRef(false);
  const [profile, setProfile] = useState<{ full_name: string | null; username: string | null } | null>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const filesInputRef = useRef<HTMLInputElement>(null);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [input, setInput] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastSpokenRef = useRef<string>("");

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) return;
      const { data: p } = await supabase
        .from("profiles")
        .select("full_name, username")
        .eq("id", data.user.id)
        .maybeSingle();
      setProfile({ full_name: accountName(p, data.user.user_metadata), username: p?.username ?? null });
    })();
  }, []);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        body: () => ({ webSearch: searchRef.current }),
        headers: async (): Promise<Record<string, string>> => {
          const { data } = await supabase.auth.getSession();
          const token = data.session?.access_token;
          return token ? { Authorization: `Bearer ${token}` } : {};
        },
      }),
    [],
  );

  const { messages, sendMessage, setMessages, status, error, stop, regenerate } = useChat({
    id: threadId,
    messages: initialMessages,
    transport,
    onError: (err) => {
      setSearching(false);
      console.error("[chat:error]", err);
      toast.error(err.message || "Something went wrong. Please try again.");
    },
    onFinish: ({ message }) => {
      setSearching(false);
      // Auto-speak assistant reply when voice mode is on
      if (voiceMode && message.role === "assistant") {
        const text = message.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
        if (text && text !== lastSpokenRef.current) {
          lastSpokenRef.current = text;
          void speak(text);
        }
      }
    },
    onData: (part) => {
      if (part.type === "data-search-status") setSearching(part.data === "searching");
    },
  });

  useEffect(() => {
    if (messages.length === 0) return;
    upsertThread({ id: threadId, title: deriveTitle(messages), updatedAt: Date.now(), messages });
  }, [messages, threadId]);

  const isLoading = status === "submitted" || status === "streaming";
  const showEmpty = messages.length === 0;

  const pushLocalAssistant = (text: string) => {
    const m: UIMessage = { id: "local_" + Math.random().toString(36).slice(2, 10), role: "assistant", parts: [{ type: "text", text }] };
    setMessages((prev) => [...prev, m]);
  };
  const pushLocalUser = (text: string) => {
    const m: UIMessage = { id: "local_" + Math.random().toString(36).slice(2, 10), role: "user", parts: [{ type: "text", text }] };
    setMessages((prev) => [...prev, m]);
  };

  const handleMemoryCommand = async (text: string): Promise<boolean> => {
    const cmd = parseMemoryCommand(text);
    if (!cmd) return false;
    await refreshMemories();
    pushLocalUser(text);
    if (cmd.kind === "show") {
      const list = loadMemories();
      pushLocalAssistant(list.length === 0
        ? "I don't have any saved memories about you yet. Tell me anything you'd like me to remember! 💛"
        : "Here's what I remember about you:\n\n" + list.map((m, i) => `${i + 1}. ${m.content}`).join("\n"));
      return true;
    }
    if (cmd.kind === "clear") { await clearMemories(); pushLocalAssistant("Memory cleared. ✨"); return true; }
    if (cmd.kind === "forget") {
      const list = loadMemories();
      const match = list.find((m) => m.content.toLowerCase().includes(cmd.query.toLowerCase()));
      if (match) { await deleteMemory(match.id); pushLocalAssistant(`Memory removed: "${match.content}"`); }
      else pushLocalAssistant(`I couldn't find a memory matching "${cmd.query}".`);
      return true;
    }
    if (cmd.kind === "update") {
      const [oldText, newText] = cmd.query.split(/\s*(?:=>|→)\s*/);
      if (newText && oldText) {
        const match = loadMemories().find((m) => m.content.toLowerCase().includes(oldText.toLowerCase()));
        if (!match) { pushLocalAssistant("I couldn't find that memory. You can edit it on the Memory page."); return true; }
        await updateMemory(match.id, newText);
      } else {
        const facts = extractMemories(cmd.query);
        if (!facts.length) { pushLocalAssistant("Use old memory => new memory, or edit it on the Memory page."); return true; }
        for (const fact of facts) await addMemory(fact);
      }
      pushLocalAssistant("Memory updated. ✅");
      return true;
    }
    return false;
  };

  const [savingMemory, setSavingMemory] = useState(false);
  const submit = async () => {
    const text = input.trim();
    if ((!text && pendingFiles.length === 0 && !screenRef.current) || isLoading || savingMemory) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      toast.error("Please check your internet connection.");
      return;
    }
    setSavingMemory(true);
    try {
      if (text && pendingFiles.length === 0 && await handleMemoryCommand(text)) {
        setInput("");
        return;
      }
      // Save explicit personal facts before generation, even if generation fails.
      for (const fact of extractMemories(text)) await addMemory(fact);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save your memory.");
      return;
    } finally { setSavingMemory(false); }
    // Auto-detect image requests in any language (e.g. "tengeneza picha ya...", "draw a logo of...")
    if (text && pendingFiles.length === 0 && !screenRef.current) {
      const imgMatch = text.match(IMAGE_INTENT_RE);
      if (imgMatch && !needsImageReferences(text)) {
        setInput("");
        const prompt = (text.replace(IMAGE_INTENT_RE, "").trim() || text).replace(/^(ya|of|for|a|an|the)\s+/i, "").trim() || text;
        void generateImage(prompt);
        return;
      }
    }
    const files = pendingFiles;
    setInput("");
    setPendingFiles([]);
    // Split attachments: images/PDFs go to the model as-is; Word docs and
    // text files are converted to plain text so the model can read them.
    const attachFiles: File[] = [];
    let docText = "";
    for (const f of files) {
      if (isNativeAttachment(f)) {
        attachFiles.push(f);
      } else if (isDocx(f) || isPlainTextFile(f)) {
        try {
          const extracted = (await extractFileText(f)).trim();
          if (extracted) docText += `\n\n📄 **${f.name}**:\n${extracted.slice(0, 20000)}`;
          else toast.error(`${f.name}: no readable text found.`);
        } catch {
          toast.error(`Couldn't read ${f.name}. Try a PDF or image instead.`);
        }
      } else {
        toast.error(`${f.name}: this file type isn't supported yet.`);
      }
    }
    if (screenRef.current) {
      const frame = await captureScreenFrame();
      if (frame) attachFiles.push(frame);
    }
    const dt = new DataTransfer();
    attachFiles.forEach((f) => dt.items.add(f));
    const finalText =
      (text + docText).trim() ||
      (screenRef.current ? "Angalia skrini yangu sasa na unieleze unachokiona." : attachFiles.length > 0 ? "Please read the attached file(s) and tell me what's in them." : "");
    if (!finalText && attachFiles.length === 0) return;
    await sendMessage({
      text: finalText,
      files: attachFiles.length > 0 ? dt.files : undefined,
    });
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fs = e.target.files;
    if (!fs) return;
    const arr = Array.from(fs).slice(0, 4);
    setPendingFiles((prev) => [...prev, ...arr].slice(0, 4));
    e.target.value = "";
  };

  const generateImage = async (prompt: string) => {
    const clean = prompt.trim();
    if (!clean) return;
    pushLocalUser(`🎨 ${clean}`);
    toast.loading("Creating your image…", { id: "imggen" });
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch("/api/generate-image", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sess.session?.access_token ?? ""}`,
        },
        body: JSON.stringify({ prompt: clean }),
      });
      if (!res.ok) throw new Error(await res.text());
      const { image } = await res.json();
      const m: UIMessage = {
        id: "img_" + Math.random().toString(36).slice(2, 10),
        role: "assistant",
        parts: [
          { type: "text", text: `Here's your image ✨` },
          { type: "file", mediaType: "image/png", url: image } as FileUIPart,
        ],
      };
      setMessages((prev) => [...prev, m]);
      toast.success("Image ready!", { id: "imggen" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed";
      toast.error(`Image generation failed: ${msg}`, { id: "imggen" });
    }
  };

  // Live screen sharing: the stream stays open, and every message sent while
  // sharing carries the current frame, so Rafiki sees where you navigated.
  const screenRef = useRef<{ stream: MediaStream; video: HTMLVideoElement } | null>(null);
  const [screenLive, setScreenLive] = useState(false);
  const previewRef = useRef<HTMLVideoElement | null>(null);

  const stopScreen = () => {
    screenRef.current?.stream.getTracks().forEach((t) => t.stop());
    screenRef.current = null;
    setScreenLive(false);
  };
  useEffect(() => () => screenRef.current?.stream.getTracks().forEach((t) => t.stop()), []);
  useEffect(() => {
    if (previewRef.current) previewRef.current.srcObject = screenLive ? screenRef.current?.stream ?? null : null;
  }, [screenLive]);

  const captureScreenFrame = async (): Promise<File | null> => {
    const cur = screenRef.current;
    if (!cur) return null;
    const { video } = cur;
    for (let i = 0; i < 40 && (!video.videoWidth || video.readyState < 2); i++) {
      await new Promise((r) => setTimeout(r, 50));
    }
    if (!video.videoWidth) return null;
    const scale = Math.min(1, 1600 / video.videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob ? new File([blob], `screen-${Date.now()}.jpg`, { type: "image/jpeg" }) : null;
  };

  const shareScreen = async () => {
    if (screenRef.current) { stopScreen(); return; }
    const md = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    let stream: MediaStream | null = null;
    try {
      stream = await requestScreenStream(md);
      const video = document.createElement("video");
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      await video.play();
      screenRef.current = { stream, video };
      stream.getVideoTracks()[0]?.addEventListener("ended", stopScreen);
      setScreenLive(true);
      toast.success("Skrini inashirikiwa; Rafiki ataiona unapotuma ujumbe.");
    } catch (err) {
      stream?.getTracks().forEach((track) => track.stop());
      const msg = err instanceof Error ? err.message : "Failed";
      if (!/dismissed|denied|aborted|permission/i.test(msg)) toast.error(msg, { duration: 10000 });
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Conversation className="flex-1">
        <ConversationContent className="mx-auto w-full max-w-3xl px-4 py-6">
          {showEmpty ? (
            <EmptyState
              displayName={profile?.full_name || profile?.username || null}
              onPick={(text) => sendMessage({ text })}
            />
          ) : (
            <div className="flex flex-col gap-6">
              {messages.map((m) => {
                const rawText = m.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
                const text = m.role === "assistant" ? stripImageToolJson(rawText) : rawText;
                const files = m.parts.filter((p): p is FileUIPart => p.type === "file");
                const sources = m.parts.filter((p) => p.type === "source-url" && safeSourceUrl(p.url));
                return (
                  <Message key={m.id} from={m.role}>
                    {m.role === "assistant" ? (
                      <div className="flex w-full min-w-0 items-start gap-3">
                        <Logo size={28} className="mt-0.5 shrink-0" />
                        <div className="flex min-w-0 flex-1 flex-col">
                          <MessageContent className="rafiki-markdown prose prose-sm prose-neutral dark:prose-invert max-w-none">
                            {m.parts.filter((p) => p.type === "data-image-references").map((p, index) => (
                              <ImageReferences key={`references-${index}`} data={"data" in p ? p.data : null} />
                            ))}
                            {files.length > 0 && <AttachmentList files={files} />}
                            {(() => {
                              const qz = extractQuiz(text);
                              return (<>
                                {qz.before.trim() && <MessageResponse>{qz.before}</MessageResponse>}
                                {qz.quiz && <QuizCard quiz={qz.quiz} />}
                                {qz.pending && <p className="text-sm text-muted-foreground">Preparing quiz…</p>}
                                {qz.after.trim() && <MessageResponse>{qz.after}</MessageResponse>}
                              </>);
                            })()}
                          </MessageContent>
                          {sources.length > 0 && (
                            <div className="mt-3 border-t border-border pt-3">
                              <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Globe className="size-3.5" /> Sources</p>
                              <ol className="flex flex-col gap-1.5 text-xs">
                                {sources.map((source) => source.type === "source-url" && (
                                  <li key={source.sourceId}><a href={source.url} target="_blank" rel="noopener noreferrer" className="break-words text-primary underline underline-offset-2">{source.title || new URL(source.url).hostname}</a></li>
                                ))}
                              </ol>
                            </div>
                          )}
                          {text && (
                            <AssistantActions
                              text={text}
                              files={files}
                              onRegenerate={() => regenerate()}
                            />
                          )}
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
              {(status === "submitted" || (isLoading && !messages.at(-1)?.parts.some((p) => p.type === "text" && p.text))) && (
                <Message from="assistant">
                  <div className="flex items-center gap-3">
                    <Logo size={28} className="shrink-0" />
                    <Shimmer>{searching || (status === "submitted" && webSearch) ? "Searching the web…" : "Rafiki is thinking…"}</Shimmer>
                  </div>
                </Message>
              )}
              {error && <p className="text-sm text-destructive">{error.message || "Something went wrong."}</p>}
            </div>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="border-t border-border bg-background/80 backdrop-blur">
        <div className="mx-auto w-full max-w-3xl px-4 py-4">
          <VoiceControls automatic={voiceMode} onAutomatic={setVoiceMode} busy={isLoading} />
          {screenLive && (
            <div className="mb-2 flex items-center gap-3 rounded-2xl border border-primary/40 bg-primary/10 p-2">
              <video ref={previewRef} autoPlay muted playsInline className="h-12 w-20 shrink-0 rounded-md bg-muted object-cover" />
              <div className="min-w-0 flex-1 text-xs">
                <p className="font-medium text-foreground"><span className="mr-1 inline-block h-2 w-2 animate-pulse rounded-full bg-destructive" />Live screen</p>
                <p className="truncate text-muted-foreground">Rafiki anaona skrini yako kila unapotuma ujumbe</p>
              </div>
              <Button type="button" onClick={stopScreen} variant="outline" size="sm" className="shrink-0">Stop</Button>
            </div>
          )}
          {pendingFiles.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {pendingFiles.map((f, i) => (
                <div key={i} className="group relative flex items-center gap-2 rounded-lg border border-border bg-card px-2 py-1 text-xs">
                  {f.type.startsWith("image/") ? <ImageIcon className="size-3.5" /> : <FileText className="size-3.5" />}
                  <span className="max-w-[140px] truncate">{f.name}</span>
                  <button type="button" onClick={() => setPendingFiles((p) => p.filter((_, j) => j !== i))} aria-label="Remove">
                    <X className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => { e.preventDefault(); submit(); }}
            className="flex items-center gap-2 rounded-full border border-border bg-card px-2 py-1.5 shadow-sm focus-within:border-primary/40 focus-within:shadow-glow"
          >
            {/* Left: + menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" size="icon" variant="ghost" className="size-9 shrink-0 rounded-full" aria-label="Add">
                  <Plus className="size-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56 bg-zinc-900 text-zinc-100 border-zinc-800">
                <DropdownMenuItem onClick={() => galleryInputRef.current?.click()} className="cursor-pointer focus:bg-zinc-800">
                  <ImageIcon className="mr-2 size-4" /> Gallery
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => cameraInputRef.current?.click()} className="cursor-pointer focus:bg-zinc-800">
                  <Camera className="mr-2 size-4" /> Camera
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => filesInputRef.current?.click()} className="cursor-pointer focus:bg-zinc-800">
                  <FileText className="mr-2 size-4" /> Files
                </DropdownMenuItem>
                <DropdownMenuItem onClick={shareScreen} className="cursor-pointer focus:bg-zinc-800">
                  <MonitorUp className="mr-2 size-4" /> {screenLive ? "Stop sharing" : "Share screen"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <input ref={galleryInputRef} type="file" accept="image/*" multiple hidden onChange={handleFileSelect} />
            <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" hidden onChange={handleFileSelect} />
            <input ref={filesInputRef} type="file" accept="image/*,application/pdf,text/*,.md,.csv,.json,.doc,.docx,.txt" multiple hidden onChange={handleFileSelect} />

            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submit();
                }
              }}
              rows={1}
              placeholder="Ask Rafiki"
              className="min-w-0 flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none placeholder:text-muted-foreground"
              style={{ maxHeight: "120px" }}
              autoFocus
            />

            {/* Right: mic, send */}
            <Button
              type="button" size="icon" variant={webSearch ? "secondary" : "ghost"}
              className={`size-9 shrink-0 rounded-full ${webSearch ? "text-primary" : "text-muted-foreground"}`}
              aria-label="Web search" aria-pressed={webSearch} title={webSearch ? "Web search on" : "Web search off"}
              disabled={isLoading}
              onClick={() => { const next = !webSearch; searchRef.current = next; setWebSearch(next); }}
            ><Globe className="size-4" /></Button>
            <MicInline
              onText={(t) => setInput((prev) => (prev ? prev.trimEnd() + " " + t : t))}
            />
            {isLoading ? (
              <Button type="button" size="icon" className="size-9 shrink-0 rounded-full bg-gradient-brand text-primary-foreground" onClick={stop} aria-label="Stop">
                <Square className="size-4" />
              </Button>
            ) : (
              <Button type="submit" disabled={savingMemory} size="icon" className="size-9 shrink-0 rounded-full bg-gradient-brand text-primary-foreground" aria-label="Send">
                <Send className="size-4" />
              </Button>
            )}
          </form>

          <p className="mt-2 text-center text-[11px] text-muted-foreground">
            Rafiki can make mistakes. Be kind, double-check important info.
          </p>
        </div>
      </div>
    </div>
  );
}

function MicInline({ onText }: { onText: (t: string) => void }) {
  const { listening, processing, start, stop, supported } = useSpeechRecognition({ onFinal: onText });

  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      className={`size-9 shrink-0 rounded-full ${listening ? "text-destructive animate-pulse" : ""}`}
      disabled={!supported || processing}
      onClick={() => (listening ? stop() : void start())}
      aria-label={processing ? "Transcribing audio" : listening ? "Stop recording" : "Voice input"}
      title={!supported ? "Microphone recording is not supported in this browser" : processing ? "Transcribing audio…" : listening ? "Recording… tap to transcribe" : "Record voice message"}
    >
      {processing ? <RefreshCw className="size-4 animate-spin" /> : listening ? <MicOff className="size-5" /> : <Mic className="size-5" />}
    </Button>
  );
}

function AssistantActions({
  text,
  files,
  onRegenerate,
}: {
  text: string;
  files: FileUIPart[];
  onRegenerate: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [reaction, setReaction] = useState<"like" | "dislike" | null>(null);

  const onCopy = async () => {
    // If the user has highlighted any text on the page, copy only that.
    let toCopy = text;
    try {
      const selText = window.getSelection?.()?.toString() ?? "";
      if (selText.trim().length > 0) toCopy = selText;
    } catch { /* ignore */ }
    try {
      await navigator.clipboard.writeText(toCopy);
      setCopied(true);
      toast.success(toCopy === text ? "Copied full reply" : "Copied selection");
      setTimeout(() => setCopied(false), 1600);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = toCopy;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); toast.success("Copied"); }
      catch { toast.error("Couldn't copy"); }
      document.body.removeChild(ta);
    }
  };

  const onExport = () => {
    try {
      // If there's an image attachment, download that; otherwise download .md
      const img = files.find((f) => f.mediaType?.startsWith("image/"));
      if (img) {
        const a = document.createElement("a");
        a.href = img.url;
        a.download = `rafiki-${Date.now()}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        toast.success("Image downloaded");
        return;
      }
      const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `rafiki-${Date.now()}.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Downloaded");
    } catch {
      toast.error("Couldn't download");
    }
  };

  const btn = "h-7 gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground";

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-0.5">
      <Button type="button" variant="ghost" size="sm" onClick={onCopy} aria-label="Copy" className={btn}>
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        {copied ? "Copied" : "Copy"}
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={() => { setReaction("like"); toast.success("Thanks for the feedback! 💛"); }} aria-label="Like" className={`${btn} ${reaction === "like" ? "text-primary" : ""}`}>
        <ThumbsUp className="size-3.5" />
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={() => { setReaction("dislike"); toast("Got it — I'll try to do better."); }} aria-label="Dislike" className={`${btn} ${reaction === "dislike" ? "text-destructive" : ""}`}>
        <ThumbsDown className="size-3.5" />
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={onExport} aria-label="Export" className={btn}>
        <Download className="size-3.5" /> Export
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={onRegenerate} aria-label="Regenerate" className={btn}>
        <RefreshCw className="size-3.5" /> Regenerate
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="sm" aria-label="More" className={btn}>
            <MoreHorizontal className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-44">
          <DropdownMenuItem onClick={() => { const selection = window.getSelection()?.toString().trim(); void speak(selection || text); }}>
            <Volume2 className="mr-2 size-4" /> Read aloud
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => { cancelSpeech(); }}>
            <VolumeX className="mr-2 size-4" /> Stop speaking
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onExport}>
            <Download className="mr-2 size-4" /> Download as .md
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function AttachmentList({ files }: { files: FileUIPart[] }) {
  return (
    <div className="not-prose mb-2 flex flex-wrap gap-2">
      {files.map((f, i) =>
        f.mediaType?.startsWith("image/") ? (
          <img key={i} src={f.url} alt={f.filename ?? "attachment"} className="max-h-72 rounded-lg border border-border object-cover" />
        ) : (
          <div key={i} className="rounded-md border border-border bg-muted/40 px-2 py-1 text-xs">{f.filename ?? "file"}</div>
        ),
      )}
    </div>
  );
}

function greetingForTime(name: string | null): { greeting: string; emoji: string } {
  const h = new Date().getHours();
  const who = name ? `, ${name}` : "";
  if (h < 5) return { greeting: `Still up${who}?`, emoji: "🌙" };
  if (h < 12) return { greeting: `Good morning${who}`, emoji: "🌅" };
  if (h < 17) return { greeting: `Good afternoon${who}`, emoji: "☀️" };
  if (h < 21) return { greeting: `Good evening${who}`, emoji: "🌇" };
  return { greeting: `Good evening${who}`, emoji: "🌙" };
}

const SUGGESTIONS = [
  "Nielezee kwa kina kuhusu akili bandia (AI).",
  "Help me draft a heartfelt birthday message for my best friend.",
  "Explain the difference between supervised and unsupervised learning.",
  "Nipe ushauri wa namna ya kujenga tabia ya kusoma kila siku.",
];

function EmptyState({ onPick, displayName }: { onPick: (text: string) => void; displayName: string | null }) {
  const { greeting, emoji } = greetingForTime(displayName);
  return (
    <div className="flex flex-col items-center justify-center gap-6 py-10 text-center">
      <Logo size={72} className="shadow-glow" />
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          {greeting} <span className="text-gradient-brand">{emoji}</span>
        </h1>
        <p className="mx-auto max-w-md text-sm text-muted-foreground">
          I'm Rafiki — your warm AI friend. Ask me anything, attach an image, generate one, or tap the mic to talk. 💛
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
