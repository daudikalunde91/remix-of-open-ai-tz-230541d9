import type { UIMessage } from "ai";

export function safeSourceUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch { return null; }
}

// Only the current question is sent to search, not account identity, memories,
// uploaded document text, or previous conversations.
export function searchQuestion(messages: UIMessage[]): string {
  const last = [...messages].reverse().find((message) => message.role === "user");
  return (last?.parts.filter((p) => p.type === "text").map((p) => p.text).join(" ") ?? "")
    .split("\n\n📄 **")[0]?.trim().slice(0, 4000) ?? "";
}