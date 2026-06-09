import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";

export const Route = createFileRoute("/api/generate-image")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        // Auth check
        const authHeader = request.headers.get("authorization") ?? "";
        if (!authHeader.startsWith("Bearer ")) {
          return new Response("Unauthorized", { status: 401 });
        }
        const token = authHeader.slice(7).trim();
        const SUPABASE_URL = process.env.SUPABASE_URL;
        const SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY;
        if (!token || !SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
          return new Response("Unauthorized", { status: 401 });
        }
        try {
          const authClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
            auth: { persistSession: false, autoRefreshToken: false },
          });
          const { data, error } = await authClient.auth.getClaims(token);
          if (error || !data?.claims?.sub) {
            return new Response("Unauthorized", { status: 401 });
          }
        } catch {
          return new Response("Unauthorized", { status: 401 });
        }

        const { prompt } = (await request.json()) as { prompt?: string };
        if (!prompt || typeof prompt !== "string" || prompt.length > 2000) {
          return new Response("Invalid prompt", { status: 400 });
        }

        const key = process.env.LOVABLE_API_KEY;
        if (!key) return new Response("Service unavailable", { status: 500 });

        try {
          const upstream = await fetch(
            "https://ai.gateway.lovable.dev/v1/images/generations",
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${key}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                model: "google/gemini-2.5-flash-image-preview",
                prompt,
              }),
            },
          );
          if (!upstream.ok) {
            const txt = await upstream.text();
            return new Response(txt || "Image generation failed", { status: upstream.status });
          }
          const json = await upstream.json();
          // Extract base64 image data
          const b64 =
            json?.data?.[0]?.b64_json ||
            json?.choices?.[0]?.message?.images?.[0]?.image_url?.url ||
            null;
          if (!b64) {
            return new Response(JSON.stringify({ error: "No image returned" }), {
              status: 500,
              headers: { "Content-Type": "application/json" },
            });
          }
          const dataUrl = b64.startsWith("data:") ? b64 : `data:image/png;base64,${b64}`;
          return new Response(JSON.stringify({ image: dataUrl }), {
            headers: { "Content-Type": "application/json" },
          });
        } catch (err) {
          const m = err instanceof Error ? err.message : "Unknown error";
          console.error("[api/generate-image]", m);
          return new Response("Image generation failed", { status: 500 });
        }
      },
    },
  },
});
