import { describe, expect, it } from "vitest";
import { safeSourceUrl, searchQuestion } from "./web-search";

describe("web search privacy and sources", () => {
  it("searches only the latest question without uploaded document text", () => {
    expect(searchQuestion([
      { id: "old", role: "user", parts: [{ type: "text", text: "My name is Private Name" }] },
      { id: "new", role: "user", parts: [{ type: "text", text: "Habari za leo?\n\n📄 **private.docx**:\nPrivate document" }] },
    ])).toBe("Habari za leo?");
  });
  it("allows real source links and rejects executable URLs", () => {
    expect(safeSourceUrl("https://example.com/news")).toBe("https://example.com/news");
    expect(safeSourceUrl("javascript:alert(1)")).toBeNull();
    expect(safeSourceUrl("data:text/html,secret")).toBeNull();
  });
});