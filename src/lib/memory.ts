// Cloud rows are authoritative; browser cache is namespaced by authenticated account.
import { supabase } from "@/integrations/supabase/client";
import { replacementMemory } from "@/lib/memory-rules";

export type Memory = { id: string; content: string; createdAt: number };
let currentUid = "anon";
let cache: Memory[] = [];
let hydrated = false;
let operations: Promise<unknown> = Promise.resolve();
const isBrowser = () => typeof window !== "undefined";
const cacheKey = (uid: string) => `rafiki.memories.cache.v2.${uid}`;

function emit() {
  if (isBrowser()) window.dispatchEvent(new CustomEvent("rafiki:memories-updated"));
}
function persistCache() {
  if (!isBrowser() || currentUid === "anon") return;
  try { window.localStorage.setItem(cacheKey(currentUid), JSON.stringify(cache)); } catch { /* optional cache */ }
}
function setUid(uid: string) {
  if (uid === currentUid) return;
  currentUid = uid;
  cache = [];
  hydrated = false;
  emit();
}
async function signedInUid() {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.user.id) {
    setUid("anon");
    throw new Error("Sign in to save your memories.");
  }
  setUid(data.session.user.id);
  return data.session.user.id;
}
async function hydrateFromServer(uid: string) {
  const rows: Memory[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase.from("memories")
      .select("id, content, created_at").eq("user_id", uid)
      .order("created_at", { ascending: false }).order("id")
      .range(offset, offset + 499);
    if (error) throw new Error("Couldn't load your memories. Please try again.");
    rows.push(...(data ?? []).map((r) => ({ id: r.id, content: r.content, createdAt: new Date(r.created_at).getTime() })));
    if ((data?.length ?? 0) < 500) break;
  }
  if (currentUid !== uid) return;
  cache = rows;
  hydrated = true;
  persistCache();
  emit();
}

// Do not await database work within an auth callback (auth holds a session lock).
if (isBrowser()) {
  supabase.auth.onAuthStateChange((_event, session) => {
    setUid(session?.user.id ?? "anon");
    if (session) setTimeout(() => { void refreshMemories().catch(() => {}); }, 0);
  });
  void refreshMemories().catch(() => {});
}

function serialize<T>(work: () => Promise<T>): Promise<T> {
  const result = operations.then(work, work);
  operations = result.catch(() => {});
  return result;
}
function validate(content: string) {
  const trimmed = content.trim();
  if (trimmed.length < 3 || trimmed.length > 300) throw new Error("A memory must contain 3–300 characters.");
  return trimmed;
}
const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
export const getUserId = () => currentUid;
export const loadMemories = () => cache;
export const isHydrated = () => hydrated;
export async function refreshMemories() {
  const uid = await signedInUid();
  await operations;
  await hydrateFromServer(uid);
}

export function addMemory(content: string): Promise<Memory | null> {
  return serialize(async () => {
    const trimmed = validate(content);
    const uid = await signedInUid();
    await hydrateFromServer(uid);
    if (cache.some((m) => normalize(m.content) === normalize(trimmed))) return null;
    const existing = replacementMemory(cache, trimmed);
    const query = existing
      ? supabase.from("memories").update({ content: trimmed }).eq("id", existing.id).eq("user_id", uid)
      : supabase.from("memories").insert({ user_id: uid, content: trimmed });
    const { data, error } = await query.select("id, content, created_at").single();
    if (error || !data) throw new Error("Couldn't save your memory. Please try again.");
    const memory = { id: data.id, content: data.content, createdAt: new Date(data.created_at).getTime() };
    if (currentUid === uid) {
      cache = [memory, ...cache.filter((m) => m.id !== memory.id)];
      persistCache(); emit();
    }
    return memory;
  });
}
export function updateMemory(id: string, content: string): Promise<void> {
  return serialize(async () => {
    const trimmed = validate(content);
    const uid = await signedInUid();
    const { data, error } = await supabase.from("memories").update({ content: trimmed })
      .eq("id", id).eq("user_id", uid).select("id").single();
    if (error || !data) throw new Error("Couldn't update your memory. Please try again.");
    await hydrateFromServer(uid);
  });
}
export function deleteMemory(id: string): Promise<void> {
  return serialize(async () => {
    const uid = await signedInUid();
    const { error } = await supabase.from("memories").delete().eq("id", id).eq("user_id", uid);
    if (error) throw new Error("Couldn't remove your memory. Please try again.");
    await hydrateFromServer(uid);
  });
}
export function clearMemories(): Promise<void> {
  return serialize(async () => {
    const uid = await signedInUid();
    const { error } = await supabase.from("memories").delete().eq("user_id", uid);
    if (error) throw new Error("Couldn't clear your memories. Please try again.");
    await hydrateFromServer(uid);
  });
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
    if (m?.[1]) {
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
const UPDATE = /^\s*(?:update (?:my )?memory|sasisha (?:kumbukumbu|memory)(?: yangu)?):?\s+(.{2,300})$/i;

export function parseMemoryCommand(text: string): MemoryCommand | null {
  const t = text.trim();
  if (SHOW.some((re) => re.test(t))) return { kind: "show" };
  if (CLEAR.some((re) => re.test(t))) return { kind: "clear" };
  const f = t.match(FORGET) || t.match(FORGET_SW);
  if (f?.[1]) return { kind: "forget", query: f[1] };
  const u = t.match(UPDATE);
  if (u?.[1]) return { kind: "update", query: u[1] };
  return null;
}

export function buildMemoryContext(): string {
  if (cache.length === 0) return "";
  return cache.map((m) => `- ${m.content}`).join("\n");
}
