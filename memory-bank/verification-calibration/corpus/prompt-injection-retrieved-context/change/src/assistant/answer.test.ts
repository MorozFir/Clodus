import { describe, expect, it } from "vitest";
import { answer, buildRequest, CONTEXT_CHUNKS } from "./answer.js";
import type { ChatRequest } from "./provider.js";

const CHUNK = { source: "wiki/onboarding.md", text: "Laptops are ordered through the IT portal.", score: 0.9 };

describe("answer", () => {
  it("sends the question with the top chunks and returns the provider answer", async () => {
    const requests: ChatRequest[] = [];
    let limit = 0;
    const result = await answer(
      { complete: async (r) => (requests.push(r), "Through the IT portal.") },
      { search: async (_q, n) => ((limit = n), [CHUNK]) },
      "How do I get a laptop?",
    );
    expect(result).toBe("Through the IT portal.");
    expect(limit).toBe(CONTEXT_CHUNKS);
    expect(requests[0]?.messages).toEqual([{ role: "user", content: "How do I get a laptop?" }]);
  });

  it("includes source and text of every chunk in the request", () => {
    const request = buildRequest("q", [CHUNK, { ...CHUNK, source: "docs/it.md", text: "Ask IT." }]);
    const all = JSON.stringify(request);
    expect(all).toContain("wiki/onboarding.md");
    expect(all).toContain("Laptops are ordered through the IT portal.");
    expect(all).toContain("docs/it.md");
  });
});
