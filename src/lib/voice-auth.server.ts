import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { accountName } from "./memory-rules";

export async function voiceAccount(token: string) {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!token || !url || !key) throw new Error("Sign in to use voice.");
  const client = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) throw new Error("Sign in to use voice.");
  return { client, user: data.user };
}
export async function voiceContext(token: string) {
  const { client, user } = await voiceAccount(token);
  const [profile, memories] = await Promise.all([
    client.from("profiles").select("full_name, username").eq("id", user.id).maybeSingle(),
    client.from("memories").select("content").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50),
  ]);
  return JSON.stringify({ name: accountName(profile.data, user.user_metadata), memories: memories.data?.map((row) => row.content) ?? [] }).slice(0, 8000);
}
export function bearerToken(request: Request) {
  return request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? "";
}
