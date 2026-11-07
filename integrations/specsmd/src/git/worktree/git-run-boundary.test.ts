import { describe, expect, it } from "vitest";
import { gitText } from "./git-run.js";

describe("git text compatibility boundary", () => {
  it("retains trimmed non NUL commit lookup output", async () => {
    expect(
      await gitText(
        () => Promise.resolve({ status: 0, stdout: "  abc123\n", stderr: "" }),
        "/fixture",
        ["rev-parse", "HEAD"],
        "read commit",
      ),
    ).toBe("abc123");
  });
  it("retains contextual errors for NUL pathname commands", async () => {
    await expect(
      gitText(
        () =>
          Promise.resolve({
            status: 7,
            stdout: "",
            stderr: " fixture refusal\n",
          }),
        "/fixture",
        ["ls-files", "-z"],
        "list ignored content",
      ),
    ).rejects.toThrow(
      "list ignored content: git ls-files -z exited with 7: fixture refusal",
    );
  });
});
