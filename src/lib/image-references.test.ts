import { describe, expect, it, vi, afterEach } from "vitest";
import { imageReferenceAnswerError, imageReferenceQuery, needsImageReferences, safeImageReferenceUrl } from "./image-references";
import { searchImageReferences } from "./image-references.server";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
describe("real web image references", () => {
  it("explains text-credit failure without blaming the successful image search", () => {
    expect(imageReferenceAnswerError({ statusCode: 402 })).toContain("AI credits are insufficient");
    expect(imageReferenceAnswerError(new Error("private provider details"))).not.toContain("private provider details");
  });
  it("finds reference images for visual questions in Swahili and English", () => {
    expect(needsImageReferences("Nionyeshe picha ya Mlima Kilimanjaro")).toBe(true);
    expect(needsImageReferences("Mlima Kilimanjaro una muonekano gani?")).toBe(true);
    expect(needsImageReferences("Explain a V6 engine with pictures")).toBe(true);
  });
  it("keeps generation requests and normal chat separate", () => {
    expect(needsImageReferences("Tengeneza picha ya paka")).toBe(false);
    expect(needsImageReferences("Generate an image of clouds")).toBe(false);
    expect(needsImageReferences("Explain Kilimanjaro without images")).toBe(false);
    expect(needsImageReferences("Habari za leo?")).toBe(false);
  });
  it("rejects unsafe remote media links", () => {
    for (const url of ["javascript:alert(1)", "http://example.com/a.png", "https://127.0.0.1/a", "https://user:pass@example.com/a", "https://files.local/a"]) expect(safeImageReferenceUrl(url)).toBe(false);
    expect(safeImageReferenceUrl("https://images.example.com/photo.jpg")).toBe(true);
  });
  it("searches only the supplied question and keeps verified sources", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test"); vi.stubEnv("PARALLEL_API_KEY", "test");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ results: [
      { image_url: "https://images.example.com/a.jpg", source_page_url: "https://example.com/landmark", title: "Landmark" },
      { image_url: "javascript:alert(1)", source_page_url: "https://example.com", title: "Bad" },
    ] })));
    vi.stubGlobal("fetch", fetchMock);
    const result = await searchImageReferences("Nionyeshe picha ya Kilimanjaro", new AbortController().signal);
    expect(result.images).toEqual([{ imageUrl: "https://images.example.com/a.jpg", sourceUrl: "https://example.com/landmark", title: "Landmark" }]);
    const options = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(JSON.parse(String(options.body)).search_queries).toEqual([imageReferenceQuery("Nionyeshe picha ya Kilimanjaro")]);
  });
  it("keeps image failures non-fatal for the text answer", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test"); vi.stubEnv("PARALLEL_API_KEY", "test");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("Insufficient balance", { status: 402 })));
    expect(await searchImageReferences("Kilimanjaro", new AbortController().signal)).toEqual({ images: [], error: "Image search is temporarily unavailable because its usage balance is insufficient." });
  });
});