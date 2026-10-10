// EN: Tests of follow-up-worktrees AC-5: ref names that `git check-ref-format --branch` refuses are rejected up front.
// RU: Тесты follow-up-worktrees AC-5: имена ссылок, которые отвергает `git check-ref-format --branch`, отклоняются сразу.
import { spawnSync } from "node:child_process";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { assertConfigRefName, assertRefName } from "./refs.js";

// EN: Runs the promise-returning check whether it throws synchronously or rejects.
// RU: Выполняет проверку, возвращающую promise, независимо от того, бросает она синхронно или отклоняет promise.
async function settle<T>(action: () => Promise<T>): Promise<unknown> {
  try {
    await action();
    return undefined;
  } catch (error) {
    return error;
  }
}

function gitRefuses(name: string): boolean {
  return (
    spawnSync("git", ["check-ref-format", "--branch", name], {
      encoding: "utf8",
    }).status !== 0
  );
}

const REFUSED = [
  { label: "trailing slash", name: "dev/" },
  { label: "double dot", name: "a..b" },
  { label: "double slash", name: "a//b" },
  { label: ".lock suffix", name: "dev.lock" },
  { label: ".lock suffix of a component", name: "a.lock/b" },
  { label: "trailing dot", name: "x." },
  { label: "empty name", name: "" },
  { label: "space", name: "a b" },
  { label: "leading dash", name: "-x" },
  { label: "tilde", name: "a~b" },
  { label: "colon", name: "a:b" },
  { label: "leading slash", name: "/a" },
  { label: "component with leading dot", name: "a/.b" },
];

const ACCEPTED = [
  "dev",
  "origin",
  "feature/git-workflow--inception--git-workflow-87d7fac1",
  "release/1.2.0",
  "a.b",
];

describe("assertRefName", () => {
  it.each(ACCEPTED)(
    "follow-up-worktrees AC-5 the name '%s' that git accepts is returned unchanged",
    async (name) => {
      await expect(assertRefName(name, "branch")).resolves.toBe(name);
    },
  );

  it.each(REFUSED)(
    "follow-up-worktrees AC-5 the name with $label is refused with exit 3 naming what was checked",
    async ({ name }) => {
      const error = await settle(() => assertRefName(name, "topic branch"));
      expect(error).toBeInstanceOf(Error);
      expect((error as { exitCode?: unknown }).exitCode).toBe(3);
      expect((error as Error).message).toContain("topic branch");
    },
  );

  it("follow-up-worktrees AC-5 property: any string that git check-ref-format --branch refuses is rejected", async () => {
    const unit = fc.constantFrom(
      "a",
      "b",
      "x",
      "1",
      ".",
      "/",
      "-",
      "~",
      "^",
      ":",
      "?",
      "*",
      "[",
      " ",
      "@",
      "{",
      "lock",
      ".lock",
      "..",
      "//",
    );
    await fc.assert(
      fc.asyncProperty(
        fc
          .array(unit, { minLength: 0, maxLength: 6 })
          .map((parts) => parts.join("")),
        async (name) => {
          fc.pre(gitRefuses(name));
          const error = await settle(() => assertRefName(name, "branch"));
          expect(error).toBeInstanceOf(Error);
          expect((error as { exitCode?: unknown }).exitCode).toBe(3);
        },
      ),
      { numRuns: 60, includeErrorInReport: true },
    );
  });
});

describe("assertConfigRefName", () => {
  it.each(REFUSED.filter((item) => item.name !== ""))(
    "follow-up-worktrees AC-5 the configuration value with $label is refused with exit 7 naming the key",
    async ({ name }) => {
      const error = await settle(() =>
        assertConfigRefName(name, "base_branch"),
      );
      expect(error).toBeInstanceOf(Error);
      expect((error as { exitCode?: unknown }).exitCode).toBe(7);
      expect((error as Error).message).toContain("base_branch");
    },
  );

  it("follow-up-worktrees AC-5 a valid configuration value is returned unchanged", async () => {
    await expect(assertConfigRefName("origin", "remote")).resolves.toBe(
      "origin",
    );
  });
});
