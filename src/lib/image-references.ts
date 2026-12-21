import { z } from "zod";

// Reference links are remote media, never executable, credentialed or local URLs.
export function safeImageReferenceUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password &&
      !u.port && u.hostname.includes(".") &&
      !/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(u.hostname) &&
      !/\.(local|internal|localhost)$/i.test(u.hostname) &&
      !/^\d+(\.\d+){3}$/.test(u.hostname);
  } catch { return false; }
}
const publicUrl = z.string().max(4000).refine(safeImageReferenceUrl);
export const imageReferenceSchema = z.object({
  imageUrl: publicUrl,
  sourceUrl: publicUrl,
  title: z.string().min(1).max(500),
});
export const imageReferencesSchema = z.object({
  images: z.array(imageReferenceSchema).max(5),
  error: z.string().max(300).optional(),
});
export type ImageReference = z.infer<typeof imageReferenceSchema>;

export function needsImageReferences(question: string): boolean {
  if (/\b(generate|create|draw|paint|design|tengeneza|tengenezee|chora|umba)\b/i.test(question)) return false;
  if (/\b(without (images|pictures)|no (images|pictures)|bila picha)\b/i.test(question)) return false;
  return /\b(picha (halisi|za (mfano|marejeleo|mtandaoni))|image references?|reference (images?|photos?)|web images?)\b/i.test(question) ||
    /\b(show|find|search|onyesha|nionyeshe|tafuta|leta)\b.*\b(picha|images?|photos?|pictures?)\b/i.test(question) ||
    /\b(looks? like|appearance of|muonekano|mwonekano|inaonekanaje|unaonekanaje|inavyoonekana|unavyoonekana)\b/i.test(question) ||
    /\b(eleza|explain|compare|linganisha|tofauti)\b.*\b(with (images?|pictures?|photos?)|kwa picha|picha za mfano)\b/i.test(question);
}

export function imageReferenceQuery(question: string): string {
  return question.replace(/\b(please|tafadhali|show me|find|search for|nionyeshe|onyesha|tafuta|picha halisi za|picha ya|picha za|images of|photos of|pictures of)\b/gi, " ")
    .replace(/\s+/g, " ").trim().slice(0, 200);
}

export function imageReferenceAnswerError(error: unknown): string {
  if (typeof error === "object" && error !== null &&
      (("statusCode" in error && error.statusCode === 402) || ("httpStatus" in error && error.httpStatus === 402))) {
    return "Reference images are available, but the text answer is temporarily unavailable because AI credits are insufficient.";
  }
  return "Couldn't complete the text answer. Any reference images already found are kept in this conversation.";
}