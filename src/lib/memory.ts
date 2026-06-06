// Persistent Memory System — namespaced per Supabase user.
// Falls back to "anon" prefix before sign-in (the chat is gated, so this
// is essentially a safety net during auth state transitions).

import { supabase } from "@/integrations/supabase/client";

export type Memory = {
  id: string;
  content: string;
  createdAt: number;
};

const UID_KEY_FALLBACK = "rafiki.user.id";
let currentUid = "anon";

function isBrowser() {
  return typeof window !== "undefined";
}

function memKey(uid: string) {
  return `rafiki.memories.v1.${uid}`;
}

// Initialize from current session + listen for changes.
if (isBrowser()) {
  supabase.auth.getSession().then(({ data }) => {
    const uid = data.session?.user.id;
    if (uid && uid !== currentUid) {
      currentUid = uid;
      window.dispatchEvent(new CustomEvent("rafiki:memories-updated"));
    }
  });
  supabase.auth.onAuthStateChange((_event, session) => {
    const uid = session?.user.id ?? "anon";
    if (uid !== currentUid) {
      currentUid = uid;
      window.dispatchEvent(new CustomEvent("rafiki:memories-updated"));
    }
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
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(memKey(getUserId()));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Memory[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveMemories(list: Memory[]) {
  if (!isBrowser()) return;
  window.localStorage.setItem(memKey(getUserId()), JSON.stringify(list));
  window.dispatchEvent(new CustomEvent("rafiki:memories-updated"));
}

function normalize(s: string) {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

export function addMemory(content: string): Memory | null {
  const trimmed = content.trim();
  if (!trimmed || trimmed.length < 3 || trimmed.length > 300) return null;
  const list = loadMemories();
  if (list.some((m) => normalize(m.content) === normalize(trimmed))) return null;
  const mem: Memory = {
    id: "m_" + Math.random().toString(36).slice(2, 10),
    content: trimmed,
    createdAt: Date.now(),
  };
  saveMemories([mem, ...list]);
  return mem;
}

export function deleteMemory(id: string) {
  saveMemories(loadMemories().filter((m) => m.id !== id));
}

export function clearMemories() {
  saveMemories([]);
}

export function updateMemory(id: string, content: string) {
  const list = loadMemories().map((m) =>
    m.id === id ? { ...m, content: content.trim() } : m,
  );
  saveMemories(list);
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
  const list = loadMemories();
  if (list.length === 0) return "";
  return list.map((m) => `- ${m.content}`).join("\n");
}
