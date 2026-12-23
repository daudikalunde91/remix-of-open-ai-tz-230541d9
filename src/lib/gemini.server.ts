import { createGoogleGenerativeAI } from "@ai-sdk/google";

// The connector owns the provider credential; never send its gateway key to Google.
export function createRafikiGeminiModel() {
  const gatewayKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["UDC_GOOGLE_GEMINI_API_API_KEY"];
  if (!gatewayKey || !connectionKey) throw new Error("Gemini is not connected yet.");
  const google = createGoogleGenerativeAI({
    baseURL: "https://connector-gateway.lovable.dev/udc_google_gemini_api/v1beta",
    apiKey: connectionKey,
    fetch: (url, options) => {
      const headers = new Headers(options?.headers);
      headers.delete("x-goog-api-key");
      headers.set("Authorization", `Bearer ${gatewayKey}`);
      headers.set("X-Connection-Api-Key", connectionKey);
      return fetch(url, { ...options, headers });
    },
  });
  return google("gemini-3.5-flash-lite");
}

export function geminiChatInstructions(persona: string) {
  return persona + "\n\n## PRIVACY\nSaved account memories and profile information are not supplied to this conversation. Do not claim to know them or that memories were saved. Use only information the user supplies in this conversation.";
}

export function geminiChatError(error: unknown) {
  const status = typeof error === "object" && error !== null && "statusCode" in error ? error.statusCode : undefined;
  console.error("[gemini-chat] Request failed", typeof status === "number" ? status : "unknown");
  if (status === 429) return "Gemini imefikia kikomo cha matumizi. Tafadhali jaribu tena baadaye; kikomo hiki kinahusu watumiaji wote wa Rafiki.";
  if (status === 402 || status === 403) return "Huduma ya AI haipatikani kwa sasa. Mmiliki anahitaji kukagua ruhusa au salio la huduma.";
  if (status === 401) return "Muunganisho wa Gemini unahitaji kukaguliwa na mmiliki.";
  return "Samahani, Rafiki hakuweza kujibu sasa. Swali lako limebaki hapa; jaribu tena baadaye.";
}