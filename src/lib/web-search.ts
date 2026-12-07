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
// Questions about current, live or changing facts trigger web search automatically.
const LIVE_INFO_RE = /\b(today|tonight|now|current(ly)?|latest|recent|news|this (week|month|year)|yesterday|price|prices|exchange rate|weather|forecast|score|scores|results?|standings|live|202[5-9]|leo|sasa hivi|habari za|hivi karibuni|wiki hii|mwaka huu|jana|bei ya|bei za|hali ya hewa|matokeo|kiwango cha ubadilishaji|aujourd'hui|actualités|météo|prix)\b/i;
const NO_SEARCH_RE = /\b(quiz|exam|test me|mtihani|maswali|tunga|write|andika|translate|tafsiri|poem|shairi|story|hadithi)\b/i;

export function needsWebSearch(question: string): boolean {
  const q = question.trim();
  if (q.length < 8) return false;
  return LIVE_INFO_RE.test(q) && !NO_SEARCH_RE.test(q);
}
