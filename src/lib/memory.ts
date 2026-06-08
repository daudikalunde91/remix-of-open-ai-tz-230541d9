// Persistent Memory System — stored in Supabase `memories` table per user,
// with a local cache for fast synchronous reads from the UI.

import { supabase } from "@/integrations/supabase/client";

export type Memory = {
  id: string;
  content: string;
  createdAt: number;
};

const UID_KEY_FALLBACK = "rafiki.user.id";
let currentUid: string = "anon";
let cache: Memory[] = [];
let hydrated = false;

function isBrowser() {
  return typeof window !== "undefined";
}

function cacheKey(uid: string) {
  return `rafiki.memories.cache.v2.${uid}`;
}

function emit() {
  if (isBrowser()) {
    window.dispatchEvent(new CustomEvent("rafiki:memories-updated"));
  }
}

function persistCache() {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(cacheKey(currentUid), JSON.stringify(cache));
  } catch {
    // ignore quota
  }
}

function loadCache(uid: string): Memory[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(cacheKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Memory[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function hydrateFromServer() {
  if (currentUid === "anon") {
    cache = [];
    hydrated = true;
    emit();
    return;
  }
  const { data, error } = await supabase
    .from("memories")
    .select("id, content, created_at")
    .order("created_at", { ascending: false });
  if (error) {
    console.warn("[memory] hydrate failed", error.message);
    return;
  }
  cache = (data ?? []).map((r) => ({
    id: r.id as string,
    content: r.content as string,
    createdAt: new Date(r.created_at as string).getTime(),
  }));
  hydrated = true;
  persistCache();
  emit();
}

function setUid(uid: string) {
  if (uid === currentUid) return;
  currentUid = uid;
  cache = loadCache(uid); // optimistic cache while server hydrates
  hydrated = false;
  emit();
  void hydrateFromServer();
}

// Initialize from current session + listen for changes.
if (isBrowser()) {
  void supabase.auth.getSession().then(({ data }) => {
    const uid = data.session?.user.id ?? "anon";
    setUid(uid);
  });
  supabase.auth.onAuthStateChange((_event, session) => {
    setUid(session?.user.id ?? "anon");
  });
}

export function getUserId(): string {
  if (currentUid !== "anon") return currentUid;
  if (!isBrowser()) return "anon";
  let id = window.localStorage.getItem(UID_KEY_FALLBACK);
  if (!id) {
    id = "u_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    window.localStorage.setItem(UID_KEY_FALLBACK, id);
  }
  return id;
}

export function loadMemories(): Memory[] {
  return cache;
}

function normalize(s: string) {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

function newUuid(): string {
  if (isBrowser() && typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return (crypto as Crypto).randomUUID();
  }
  // RFC4122-ish fallback
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function addMemory(content: string): Memory | null {
  const trimmed = content.trim();
  if (!trimmed || trimmed.length < 3 || trimmed.length > 300) return null;
  if (cache.some((m) => normalize(m.content) === normalize(trimmed))) return null;

  const mem: Memory = { id: newUuid(), content: trimmed, createdAt: Date.now() };
  cache = [mem, ...cache];
  persistCache();
  emit();

  if (currentUid !== "anon") {
    void supabase
      .from("memories")
      .insert({ id: mem.id, user_id: currentUid, content: trimmed })
      .then(({ error }) => {
        if (error) {
          console.warn("[memory] insert failed", error.message);
          // rollback
          cache = cache.filter((m) => m.id !== mem.id);
          persistCache();
          emit();
        }
      });
  }
  return mem;
}

export function deleteMemory(id: string) {
  const prev = cache;
  cache = cache.filter((m) => m.id !== id);
  persistCache();
  emit();
  if (currentUid !== "anon") {
    void supabase
      .from("memories")
      .delete()
      .eq("id", id)
      .then(({ error }) => {
        if (error) {
          console.warn("[memory] delete failed", error.message);
          cache = prev;
          persistCache();
          emit();
        }
      });
  }
}

export function clearMemories() {
  const prev = cache;
  cache = [];
  persistCache();
  emit();
  if (currentUid !== "anon") {
    void supabase
      .from("memories")
      .delete()
      .eq("user_id", currentUid)
      .then(({ error }) => {
        if (error) {
          console.warn("[memory] clear failed", error.message);
          cache = prev;
          persistCache();
          emit();
        }
      });
  }
}

export function updateMemory(id: string, content: string) {
  const trimmed = content.trim();
  cache = cache.map((m) => (m.id === id ? { ...m, content: trimmed } : m));
  persistCache();
  emit();
  if (currentUid !== "anon") {
    void supabase
      .from("memories")
      .update({ content: trimmed })
      .eq("id", id)
      .then(({ error }) => {
        if (error) console.warn("[memory] update failed", error.message);
      });
  }
}

export async function refreshMemories(): Promise<void> {
  await hydrateFromServer();
}

export function isHydrated(): boolean {
  return hydrated;
}

// ---- Auto-detection ----------------------------------------------------

const PATTERNS: { re: RegExp; label: (m: RegExpMatchArray) => string }[] = [
  { re: /\bmy name is\s+([A-Za-zÀ-ÿ' .-]{2,40})/i, label: (m) => `User's name is ${m[1].trim()}.` },
  { re: /\bcall me\s+([A-Za-zÀ-ÿ' .-]{2,40})/i, label: (m) => `User prefers to be called ${m[1].trim()}.` },
  { re: /\bjina langu ni\s+([A-Za-zÀ-ÿ' .-]{2,40})/i, label: (m) => `User's name is ${m[1].trim()}.` },
  { re: /\bniite\s+([A-Za-zÀ-ÿ' .-]{2,40})/i, label: (m) => `User prefers to be called ${m[1].trim()}.` },
  { re: /\bi (?:am|'m)\s+(?:a|an)\s+([a-z][a-z\s]{2,40})/i, label: (m) => `User is a ${m[1].trim()}.` },
  { re: /\bi work as\s+(?:a|an)?\s*([a-z][a-z\s]{2,40})/i, label: (m) => `User works as ${m[1].trim()}.` },
  { re: /\bi study\s+([a-z][a-z\s]{2,40})/i, label: (m) => `User studies ${m[1].trim()}.` },
  { re: /\bninasoma\s+([a-z][a-z\s]{2,40})/i, label: (m) => `User studies ${m[1].trim()}.` },
  { re: /\bninafanya kazi (?:kama|ya)\s+([a-z][a-z\s]{2,40})/i, label: (m) => `User works as ${m[1].trim()}.` },
  { re: /\bmy favou?rite\s+([a-z\s]{2,40})\s+is\s+([a-z0-9][a-z0-9\s'.-]{1,60})/i, label: (m) => `User's favorite ${m[1].trim()} is ${m[2].trim()}.` },
  { re: /\bi (?:love|like|enjoy)\s+([a-z][a-z\s]{2,60})/i, label: (m) => `User enjoys ${m[1].trim()}.` },
  { re: /\bi live in\s+([A-Za-zÀ-ÿ' ,.-]{2,60})/i, label: (m) => `User lives in ${m[1].trim()}.` },
  { re: /\bninaishi\s+([A-Za-zÀ-ÿ' ,.-]{2,60})/i, label: (m) => `User lives in ${m[1].trim()}.` },
  { re: /\bremember (?:that )?(.{4,200})/i, label: (m) => m[1].trim().replace(/[.!?]+$/, "") + "." },
  { re: /\bkumbuka (?:kwamba |kuwa )?(.{4,200})/i, label: (m) => m[1].trim().replace(/[.!?]+$/, "") + "." },
];

export function extractMemories(text: string): string[] {
  const out: string[] = [];
  for (const p of PATTERNS) {
    const m = text.match(p.re);
    if (m) {
      const value = p.label(m);
      if (value && !out.includes(value)) out.push(value);
    }
  }
  return out;
}

// ---- Commands ----------------------------------------------------------

export type MemoryCommand =
  | { kind: "show" }
  | { kind: "forget"; query: string }
  | { kind: "clear" }
  | { kind: "update"; query: string };

const SHOW = [
  /^\s*show (?:my )?memor(?:y|ies)\s*\??$/i,
  /^\s*what do you know about me\??$/i,
  /^\s*nionyeshe (?:kumbukumbu|memory)( zangu)?\??$/i,
  /^\s*unajua nini kunihusu\??$/i,
];
const CLEAR = [
  /^\s*(?:delete|clear|forget) all (?:my )?memor(?:y|ies)\s*\.?$/i,
  /^\s*futa (?:kumbukumbu )?zote\s*\.?$/i,
];
const FORGET = /^\s*(?:forget|delete) (?:this memory: ?|memory: ?)?(.{2,200})$/i;
const FORGET_SW = /^\s*(?:sahau|futa)(?: kumbukumbu)?:?\s+(.{2,200})$/i;
const UPDATE = /^\s*update (?:my )?memory:?\s+(.{2,200})$/i;

export function parseMemoryCommand(text: string): MemoryCommand | null {
  const t = text.trim();
  if (SHOW.some((re) => re.test(t))) return { kind: "show" };
  if (CLEAR.some((re) => re.test(t))) return { kind: "clear" };
  const f = t.match(FORGET) || t.match(FORGET_SW);
  if (f) return { kind: "forget", query: f[1] };
  const u = t.match(UPDATE);
  if (u) return { kind: "update", query: u[1] };
  return null;
}

export function buildMemoryContext(): string {
  if (cache.length === 0) return "";
  return cache.map((m) => `- ${m.content}`).join("\n");
}
