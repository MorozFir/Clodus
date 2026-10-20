// EN: Wiring of the vendored operations and master skills to `aidlc-git` (story wire-operations-and-master-skills).
// RU: Подключение вендоренных навыков operations и master к `aidlc-git` (история wire-operations-and-master-skills).
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { REPOSITORY_ROOT } from "../src/shared/test-helpers.js";

const FLOW = join(REPOSITORY_ROOT, ".specsmd", "aidlc");
const GLOBAL_OPTIONS = new Set(["json", "log-level", "help"]);

function readFlow(relative: string): string {
  return readFileSync(join(FLOW, relative), "utf8").replace(/\\\r?\n\s*/g, " ");
}

function callsOf(text: string, prefix: string): string[] {
  const found: string[] = [];
  for (const line of text.split("\n")) {
    const at = line.indexOf(`aidlc-git ${prefix}`);
    if (at >= 0) {
      found.push(line.slice(at));
    }
  }
  return found;
}

function acceptedOptions(command: string[]): Set<string> {
  const result = spawnSync(
    join(REPOSITORY_ROOT, "integrations", "specsmd", "bin", "aidlc-git"),
    [...command, "--help"],
    { cwd: REPOSITORY_ROOT, encoding: "utf8" },
  );
  const names = new Set<string>(GLOBAL_OPTIONS);
  for (const match of result.stdout.matchAll(/^\s+--([a-z][a-z-]*)/gm)) {
    names.add(match[1] ?? "");
  }
  return names;
}

function expectAccepted(calls: string[], command: string[], label: string) {
  expect(
    calls.length,
    `${label}: calls of ${command.join(" ")}`,
  ).toBeGreaterThan(0);
  const accepted = acceptedOptions(command);
  for (const call of calls) {
    for (const match of call.matchAll(/(?:^|[\s[])--([a-z][a-z-]*)/g)) {
      const option = match[1] ?? "";
      expect(accepted.has(option), `${label}: --${option} in "${call}"`).toBe(
        true,
      );
    }
  }
}

describe("operations and master skills call aidlc-git", () => {
  test("build runs on the topic branch and takes the version tag from release", () => {
    const text = readFlow("skills/operations/build.md");
    // EN: The operations stage has no branch or worktree; its artifacts are committed on the topic branch.
    // RU: У стадии operations нет ветки и worktree; ее артефакты коммитятся в ветку topic.
    expect(text).not.toMatch(
      /aidlc-git stage start|operations (branch|worktree)/,
    );
    expect(text).toMatch(
      /aidlc-git commit --intent \S+ --stage operations --summary/,
    );

    expect(text).toMatch(/aidlc-git release start --version \S+/);
    expect(text).toMatch(/aidlc-git release finish --version \S+/);
    expect(text).not.toContain("v{version}-{commit}");
    expect(text).not.toMatch(/Tag: v\{version\}/);

    expectAccepted(callsOf(text, "commit"), ["commit"], "build");
    expectAccepted(
      callsOf(text, "release start"),
      ["release", "start"],
      "build",
    );
    expectAccepted(
      callsOf(text, "release finish"),
      ["release", "finish"],
      "build",
    );
  });

  test("analyze-context and route-request read git blocks or aidlc-git status --json", () => {
    for (const file of [
      "skills/master/analyze-context.md",
      "skills/master/route-request.md",
    ]) {
      const text = readFlow(file);
      expect(
        /aidlc-git status --json/.test(text) || /`git:` blocks?/.test(text),
        `${file}: reads git blocks or status --json`,
      ).toBe(true);
      // EN: Both skills name the artifacts whose `git:` block carries the data.
      // RU: Оба навыка называют артефакты, чей блок `git:` содержит данные.
      expect(text, file).toMatch(/requirements\.md/);
      expect(text, file).toMatch(/bolt\.md/);
      expect(text, file).toMatch(/topic branch/i);
      expect(text, file).toMatch(/target branch/i);
      expect(text, file).not.toMatch(/stage branches?/i);
      expect(text, file).toMatch(/bolt branches?/i);
      expect(text, file).toMatch(/worktrees?/i);
      expect(text, file).toMatch(/integration state/i);
      const statusCalls = callsOf(text, "status");
      if (statusCalls.length > 0) {
        expectAccepted(statusCalls, ["status"], file);
      }
    }
    // EN: Artifacts without a valid `git:` block are reported as not started.
    // RU: Артефакты без корректного блока `git:` сообщаются как не начатые.
    expect(readFlow("skills/master/analyze-context.md")).toMatch(
      /not started/i,
    );
  });
});
