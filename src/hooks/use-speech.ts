import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { resolveVoice, speechText, type VoiceId } from "@/lib/voice";
import { toast } from "sonner";

type Playback = { status: "idle" | "loading" | "playing" | "paused"; error: string | null };
const idle: Playback = { status: "idle", error: null };
let playback: Playback = idle;
const listeners = new Set<() => void>();
let player: HTMLAudioElement | null = null;
let selectedVoice: VoiceId = "neema";
let generation: AbortController | null = null;
const cache = new Map<string, string>();
function updatePlayback(next: Playback) { playback = next; listeners.forEach((fn) => fn()); }
export function setSpeechVoice(voice: VoiceId) { selectedVoice = voice; }
export function useSpeechPlayback() {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, () => playback, () => idle);
}
export function bindSpeechPlayer(element: HTMLAudioElement | null) {
  player = element;
  if (!element) return;
  element.onplaying = () => updatePlayback({ status: "playing", error: null });
  element.onpause = () => { if (playback.status === "playing") updatePlayback({ status: "paused", error: null }); };
  element.onended = () => updatePlayback(idle);
  element.onerror = () => updatePlayback({ status: "idle", error: "Audio playback failed." });
}
export function cancelSpeech() {
  generation?.abort(); generation = null;
  player?.pause();
  if (player) { player.removeAttribute("src"); player.load(); }
  updatePlayback(idle);
}
export function clearSpeechCache() {
  cancelSpeech(); cache.forEach((url) => URL.revokeObjectURL(url)); cache.clear();
}
export async function speak(text: string) {
  const clean = speechText(text);
  if (!clean) return;
  if (clean.length > 12000) { toast.error("Select a shorter section to read aloud (up to 12,000 characters)."); return; }
  cancelSpeech();
  const controller = new AbortController(); generation = controller;
  updatePlayback({ status: "loading", error: null });
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw new Error("Sign in to use voice.");
    const key = `${data.session.user.id}:${selectedVoice}:${clean}`;
    let url = cache.get(key);
    if (!url) {
      const response = await fetch("/api/tts", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session.access_token}` }, body: JSON.stringify({ text: clean, voice: selectedVoice }), signal: controller.signal });
      if (!response.ok) throw new Error(await response.text());
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob); cache.set(key, url);
      if (cache.size > 4) { const first = cache.keys().next().value; if (first) { const old = cache.get(first); if (old) URL.revokeObjectURL(old); cache.delete(first); } }
    }
    if (controller.signal.aborted || !player) return;
    player.src = url;
    try { await player.play(); } catch { updatePlayback({ status: "paused", error: null }); toast("Tap Play to listen to the AI voice."); }
  } catch (error) {
    if (controller.signal.aborted) return;
    const message = error instanceof Error ? error.message : "AI voice failed.";
    updatePlayback({ status: "idle", error: message }); toast.error(message);
  } finally { if (generation === controller) generation = null; }
}

export function useSpeechRecognition(opts?: { onFinal?: (text: string) => void }) {
  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [supported, setSupported] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const mounted = useRef(false);
  const starting = useRef(false);
  const request = useRef<AbortController | null>(null);
  const callback = useRef(opts?.onFinal); callback.current = opts?.onFinal;
  const lastRecording = useRef<Blob | null>(null);
  const release = () => { stream.current?.getTracks().forEach((track) => track.stop()); stream.current = null; };
  const transcribe = useCallback(async (blob: Blob) => {
    if (blob.size < 1024) { toast.error("Recording is too short. Speak for a little longer and try again."); return; }
    lastRecording.current = blob;
    if (!mounted.current) return;
    setProcessing(true);
    const controller = new AbortController(); request.current = controller;
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error("Sign in to use the microphone.");
      const form = new FormData();
      form.append("file", blob, blob.type.includes("mp4") ? "recording.m4a" : "recording.webm");
      const response = await fetch("/api/transcribe", { method: "POST", headers: { Authorization: `Bearer ${data.session.access_token}` }, body: form, signal: controller.signal });
      if (!response.ok) throw new Error(await response.text());
      const result: { text?: string } = await response.json();
      if (!controller.signal.aborted && mounted.current) {
        if (result.text?.trim()) { callback.current?.(result.text.trim()); lastRecording.current = null; }
        else toast("No speech was detected. Please try again.");
      }
    } catch (error) {
      if (!controller.signal.aborted) toast.error(error instanceof Error ? error.message : "Transcription failed.", { action: { label: "Retry", onClick: () => { if (lastRecording.current && mounted.current) void transcribe(lastRecording.current); } } });
    } finally { if (request.current === controller) request.current = null; if (mounted.current) setProcessing(false); }
  }, []);
  const stop = useCallback(() => { if (recorder.current?.state === "recording") recorder.current.stop(); release(); if (mounted.current) setListening(false); }, []);
  const start = useCallback(async () => {
    if (starting.current || recorder.current?.state === "recording" || request.current) return;
    starting.current = true; cancelSpeech();
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (!mounted.current) { mic.getTracks().forEach((track) => track.stop()); return; }
      stream.current = mic;
      const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((type) => MediaRecorder.isTypeSupported(type));
      const rec = new MediaRecorder(mic, mime ? { mimeType: mime } : {}); recorder.current = rec;
      const chunks: Blob[] = [];
      rec.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      rec.onstop = () => { release(); recorder.current = null; if (mounted.current) { setListening(false); void transcribe(new Blob(chunks, { type: rec.mimeType })); } };
      rec.onerror = () => { release(); if (mounted.current) setListening(false); toast.error("Microphone recording failed."); };
      mic.getAudioTracks().forEach((track) => track.addEventListener("ended", () => { if (rec.state === "recording") rec.stop(); }));
      rec.start(); setListening(true);
    } catch { toast.error("Microphone access failed. Allow microphone permission and try again."); }
    finally { starting.current = false; }
  }, [transcribe]);
  useEffect(() => {
    mounted.current = true;
    setSupported(Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function" && typeof MediaRecorder !== "undefined"));
    return () => { mounted.current = false; request.current?.abort(); if (recorder.current?.state === "recording") recorder.current.stop(); release(); };
  }, []);
  return { listening, processing, start, stop, supported };
}
