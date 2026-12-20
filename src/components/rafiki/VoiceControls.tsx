import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { AudioLines, Loader2, Mic, MicOff, Phone, PhoneOff, Play, Square } from "lucide-react";
import { useLiveVoice, type LiveEvent } from "@/hooks/use-live-voice";
import { bindSpeechPlayer, cancelSpeech, clearSpeechCache, setSpeechVoice, useSpeechPlayback } from "@/hooks/use-speech";
import { AI_VOICES, resolveVoice, type VoiceId } from "@/lib/voice";
import { supabase } from "@/integrations/supabase/client";

type Caption = { role: "user" | "assistant"; text: string; start: number; end: number };
export function VoiceControls({ automatic, onAutomatic, busy }: { automatic: boolean; onAutomatic: (value: boolean) => void; busy: boolean }) {
  const [open, setOpen] = useState(false);
  const [voice, setVoice] = useState<VoiceId>("neema");
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [thinking, setThinking] = useState(false);
  const playback = useSpeechPlayback();
  const voiceRef = useRef(voice); voiceRef.current = voice;
  const call = useLiveVoice({
    getStartContext: async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error("Sign in to start a voice call.");
      return { token: data.session.access_token, voice: voiceRef.current };
    },
    onEvent: (event: LiveEvent) => {
      if (event.type === "gateway.session.created") setSeconds(15);
      if ((event.type === "session.usage.updated" || event.type === "session.closed") && typeof event.usage?.seconds === "number") setSeconds(Math.max(15, event.usage.seconds));
      if (event.type === "app.delegation.pending") setThinking(true);
      if (event.type === "session.commentary.appended" || event.type === "app.closed") setThinking(false);
      if (event.type !== "session.input_transcript.delta" && event.type !== "session.output_transcript.delta") return;
      if (typeof event["delta"] !== "string") return;
      const role = event.type === "session.input_transcript.delta" ? "user" : "assistant";
      const text = event["delta"];
      const start = typeof event["start_ms"] === "number" ? event["start_ms"] : 0;
      const end = typeof event["end_ms"] === "number" ? event["end_ms"] : start;
      setCaptions((previous) => {
        const rows = [...previous];
        const index = rows.findIndex((row) => row.role === role && start >= row.start && start <= row.end + 1200);
        const row = rows[index];
        if (row) rows[index] = { ...row, text: row.text + text, end: Math.max(row.end, end) };
        else rows.push({ role, text, start, end });
        return rows.sort((a, b) => a.start - b.start);
      });
    },
  });
  const active = call.status === "connecting" || call.status === "connected" || call.status === "stopping";
  useEffect(() => {
    try { const saved = resolveVoice(localStorage.getItem("rafiki.ai.voice")); setVoice(saved.id); setSpeechVoice(saved.id); } catch { /* optional preference */ }
    const { data } = supabase.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") { clearSpeechCache(); call.stop(); } });
    return () => { data.subscription.unsubscribe(); clearSpeechCache(); };
  }, [call.stop]);
  const selectVoice = (id: string) => {
    const selected = resolveVoice(id); cancelSpeech(); setVoice(selected.id); setSpeechVoice(selected.id);
    try { localStorage.setItem("rafiki.ai.voice", selected.id); } catch { /* optional preference */ }
  };
  return <>
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5" disabled={busy} onClick={() => { cancelSpeech(); setOpen(true); }}><AudioLines className="size-4" /> Live voice</Button>
        <Select value={voice} onValueChange={selectVoice} disabled={active}>
          <SelectTrigger aria-label="AI voice" className="h-8 w-28 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>{AI_VOICES.map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <label className="flex items-center gap-2 text-muted-foreground"><Switch checked={automatic} onCheckedChange={onAutomatic} disabled={active} aria-label="Read replies automatically" className="scale-90" /> Auto-read</label>
    </div>
    <div className={playback.status !== "idle" || playback.error ? "mb-2 flex flex-wrap items-center gap-2" : "hidden"}>
      {playback.status === "loading" && <span role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground"><Loader2 className="size-3 animate-spin" /> Preparing AI voice…</span>}
      <audio ref={bindSpeechPlayer} controls className="h-9 max-w-full" />
      <Button type="button" size="icon" variant="ghost" aria-label="Stop AI voice" onClick={cancelSpeech} className="size-8"><Square className="size-3.5" /></Button>
      <span className="text-xs text-muted-foreground">Powered by ElevenLabs</span>
      {playback.error && <p role="alert" className="w-full text-xs text-destructive">{playback.error}</p>}
    </div>
    <Dialog open={open} onOpenChange={(value) => { if (!value) call.stop(); setOpen(value); }}>
      <DialogContent className="z-[51] flex max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md flex-col overflow-y-auto rounded-lg">
        <DialogTitle className="flex items-center gap-2"><AudioLines className="size-5 text-primary" /> Rafiki Live</DialogTitle>
        <DialogDescription>{resolveVoice(voice).name} · AI voice</DialogDescription>
        <div className="flex min-h-20 items-center justify-center gap-2 text-primary" aria-hidden="true">{["h-5", "h-9", "h-14", "h-8", "h-12", "h-6", "h-10"].map((height, index) => <span key={index} className={`w-2 rounded-full bg-primary/70 ${height} ${call.status === "connected" ? "motion-safe:animate-pulse" : ""}`} />)}</div>
        <p role="status" className="text-center text-sm text-muted-foreground">{call.status === "idle" ? "Ready to talk" : call.status === "connecting" ? "Connecting…" : call.status === "connected" ? thinking ? "Rafiki is thinking…" : "Listening" : call.status === "stopping" ? "Ending call…" : "Call ended"}</p>
        <audio ref={call.audioRef} controls className="h-10 w-full" />
        {call.error && <p role="alert" className="break-words text-sm text-destructive">{call.error}</p>}
        {captions.length > 0 && <div className="max-h-44 space-y-3 overflow-y-auto border-y border-border py-3 text-sm">{captions.map((row, index) => <p key={index} className="break-words"><span className="font-medium text-primary">{row.role === "user" ? "You" : "Rafiki"}: </span>{row.text}</p>)}</div>}
        <div className="flex flex-wrap justify-center gap-3">
          {!active && <Button type="button" onClick={() => { cancelSpeech(); setCaptions([]); setSeconds(null); setThinking(false); call.start(); }}><Phone className="mr-2 size-4" /> {call.status === "closed" ? "Call again" : "Start call"}</Button>}
          {active && <><Button type="button" variant="outline" aria-label={call.muted ? "Unmute microphone" : "Mute microphone"} disabled={call.status !== "connected"} onClick={() => call.setMuted(!call.muted)}>{call.muted ? <MicOff className="size-4" /> : <Mic className="size-4" />}</Button><Button type="button" variant="destructive" disabled={call.status === "stopping"} onClick={call.stop}><PhoneOff className="mr-2 size-4" /> End call</Button></>}
          {call.playbackBlocked && <Button type="button" variant="outline" onClick={call.resumePlayback}><Play className="mr-2 size-4" /> Play voice</Button>}
        </div>
        <p className="text-center text-xs text-muted-foreground">{seconds === null ? "Calls use AI credits, including a 15-second minimum." : `Confirmed billable voice time: ${seconds.toFixed(0)} seconds`}{call.finalized === false ? " · Final usage unconfirmed" : ""}</p>
      </DialogContent>
    </Dialog>
  </>;
}
