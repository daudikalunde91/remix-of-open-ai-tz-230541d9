import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/transcribe")({ server: { handlers: {
  POST: async ({ request }) => {
    const { voiceAccount, bearerToken } = await import("@/lib/voice-auth.server");
    try { await voiceAccount(bearerToken(request)); } catch { return new Response("Sign in to use voice.", { status: 401 }); }
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || file.size < 1024 || file.size > 20 * 1024 * 1024 || !/^(audio\/(webm|mp4|mpeg|wav|ogg)|video\/webm)/.test(file.type)) return new Response("Record for longer and upload a supported audio recording under 20 MB.", { status: 400 });
    try {
      const { transcribeAudio } = await import("@lovable.dev/ai-gateway");
      const result = await transcribeAudio({ model: "openai/gpt-transcribe", file });
      return Response.json({ text: typeof result === "string" ? result : result.text }, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
      const { GatewayError } = await import("@lovable.dev/ai-gateway");
      const status = error instanceof GatewayError ? error.httpStatus ?? 502 : 502;
      console.error("[voice:transcribe]", error instanceof GatewayError ? error.code : "transcription_failed");
      return new Response(status === 402 ? "AI credits are insufficient for transcription." : "Couldn't transcribe the recording. Please try again.", { status });
    }
  },
} } });
