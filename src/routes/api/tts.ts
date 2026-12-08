import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
export const Route = createFileRoute("/api/tts")({ server: { handlers: {
  POST: async ({ request }) => {
    const { voiceAccount, bearerToken } = await import("@/lib/voice-auth.server");
    try { await voiceAccount(bearerToken(request)); } catch { return new Response("Sign in to use voice.", { status: 401 }); }
    const schema = z.object({ text: z.string().trim().min(1).max(12000), voice: z.enum(["neema", "amani", "baraka", "juma"]) });
    const body = schema.safeParse(await request.json().catch(() => null));
    if (!body.success) return new Response("Invalid voice request.", { status: 400 });
    try {
      const { generateSpeech } = await import("@lovable.dev/ai-gateway");
      const { resolveVoice } = await import("@/lib/voice");
      const audio = await generateSpeech({ model: "elevenlabs/eleven_v3", text: body.data.text, voice_id: resolveVoice(body.data.voice).narration, output_format: "mp3_44100_128" });
      const response = audio.toResponse();
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    } catch (error) {
      const { GatewayError } = await import("@lovable.dev/ai-gateway");
      const status = error instanceof GatewayError ? error.httpStatus ?? 502 : 502;
      console.error("[voice:tts]", error instanceof GatewayError ? error.code : "generation_failed");
      return new Response(status === 402 ? "AI credits are insufficient for voice." : "AI voice could not be generated. Please try again.", { status });
    }
  },
} } });
