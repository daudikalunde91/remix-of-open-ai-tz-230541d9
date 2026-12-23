import { afterEach, describe, expect, it, vi } from "vitest";
import { streamText } from "ai";
import { createRafikiGeminiModel, geminiChatError, geminiChatInstructions } from "./gemini.server";
import { readFileSync } from "node:fs";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
describe("Gemini free-tier privacy", () => {
  it("does not retrieve account memories or profiles on either chat path", () => {
    const route = readFileSync("src/routes/api/chat.ts", "utf8");
    expect(route).not.toMatch(/\.from\("(?:memories|profiles)"\)/);
    expect(route).not.toContain("user.user_metadata");
    expect(geminiChatInstructions("Rafiki persona")).toContain("not supplied");
  });
  it("streams through the connector without sending its key as a Google key", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-gateway");
    vi.stubEnv("UDC_GOOGLE_GEMINI_API_API_KEY", "test-connection");
    const mock = vi.fn().mockResolvedValue(new Response('data: {"candidates":[{"content":{"parts":[{"text":"Habari!"}],"role":"model"},"finishReason":"STOP","index":0}]}\n\n', { headers: { "Content-Type": "text/event-stream" } }));
    vi.stubGlobal("fetch", mock);
    const result = streamText({ model: createRafikiGeminiModel(), system: geminiChatInstructions("Rafiki"), prompt: "Habari" });
    expect(await result.text).toBe("Habari!");
    const [url, options] = mock.mock.calls[0]!;
    expect(String(url)).toContain("udc_google_gemini_api/v1beta/models/gemini-3.5-flash-lite");
    expect(new Headers(options.headers).has("x-goog-api-key")).toBe(false);
    expect(String(options.body)).not.toContain("accountName");
  });
  it("explains quota failures without exposing provider details", () => {
    expect(geminiChatError({ statusCode: 429 })).toContain("kikomo");
    expect(geminiChatError({ statusCode: 402, message: "private detail" })).not.toContain("private detail");
  });
});