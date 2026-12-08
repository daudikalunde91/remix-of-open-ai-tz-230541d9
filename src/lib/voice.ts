export const AI_VOICES = [
  { id: "neema", name: "Neema", narration: "hpp4J3VqNfWAUOO0d1Us", live: "marin" },
  { id: "amani", name: "Amani", narration: "gOupLcAkjEnguROwi4oS", live: "coral" },
  { id: "baraka", name: "Baraka", narration: "OZ0L6eISlOejga3XjDFt", live: "cedar" },
  { id: "juma", name: "Juma", narration: "WQP7cQUF5aAS6Axh5yaa", live: "ash" },
] as const;
export type VoiceId = (typeof AI_VOICES)[number]["id"];
export function resolveVoice(id: unknown) {
  return AI_VOICES.find((voice) => voice.id === id) ?? AI_VOICES[0];
}
export function speechText(text: string) {
  return text.replace(/```[\s\S]*?```/g, " ").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_~]+/g, " ").replace(/\s+/g, " ").trim();
}
