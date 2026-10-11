// EN: Tests of the publish plan (prepare-and-publish-pr AC-2, AC-3, EC-4, EC-5): the ordered commands and their POSIX
// EN: quoting; the property runs the printed line through a real shell.
// RU: Тесты плана публикации (prepare-and-publish-pr AC-2, AC-3, EC-4, EC-5): упорядоченные команды и их кавычки POSIX;
// RU: свойство прогоняет напечатанную строку через настоящий shell.
import { spawnSync } from "node:child_process";
import fc from "fast-check";
import { assertProperty } from "../test-helpers.js";
import { describe, expect, it } from "vitest";
import { buildPublishPlan, formatCommand } from "./publish-plan.js";

const TITLE_MAIN = "merge(release-1.2.0): merge release/1.2.0 into main";
const TITLE_DEV = "merge(release-1.2.0): merge release/1.2.0 into dev";

describe("formatCommand", () => {
  it.each([
    {
      label: "plain words stay unquoted",
      argv: ["git", "push", "origin", "refs/heads/a:refs/heads/a"],
      line: "git push origin refs/heads/a:refs/heads/a",
    },
    {
      label: "a space needs single quotes",
      argv: ["echo", "two words"],
      line: "echo 'two words'",
    },
    {
      label: "parentheses and a colon need single quotes",
      argv: ["gh", "--title", "merge(x): merge a into b"],
      line: "gh --title 'merge(x): merge a into b'",
    },
    {
      label: "an empty element is two single quotes",
      argv: ["tool", ""],
      line: "tool ''",
    },
    {
      label: "a single quote inside is closed, escaped and reopened",
      argv: ["echo", "it's"],
      line: "echo 'it'\\''s'",
    },
    {
      label: "a dollar sign and a backtick are not expanded",
      argv: ["echo", "$HOME `id`"],
      line: "echo '$HOME `id`'",
    },
    {
      label: "a newline stays inside the quotes",
      argv: ["echo", "a\nb"],
      line: "echo 'a\nb'",
    },
  ])("prepare-and-publish-pr EC-4 $label", ({ argv, line }) => {
    expect(formatCommand(argv)).toBe(line);
  });

  it("prepare-and-publish-pr EC-4 property: a shell reads the printed line back as the same argv", async () => {
    const element = fc.oneof(
      fc.string({ maxLength: 12 }),
      fc.constantFrom(
        "",
        "'",
        "''",
        "a b",
        "$x",
        "`x`",
        "a\nb",
        "\\",
        '"q"',
        "*",
      ),
    );
    await assertProperty(
      fc.property(fc.array(element, { minLength: 1, maxLength: 5 }), (argv) => {
        // EN: `printf '%s\0'` prints every argument of the line followed by NUL.
        // RU: `printf '%s\0'` печатает каждый аргумент строки и NUL после него.
        const script = `printf '%s\\0' ${formatCommand(argv)}`;
        const result = spawnSync("sh", ["-c", script], { encoding: "utf8" });
        expect(result.status).toBe(0);
        expect(result.stdout.split("\0").slice(0, -1)).toEqual(argv);
      }),
      { numRuns: 60 },
    );
  });
});

describe("buildPublishPlan", () => {
  it("prepare-and-publish-pr EC-4 a topic plan is the push of the explicit refspec and one gh call", () => {
    const plan = buildPublishPlan({
      remote: "origin",
      prTool: "gh",
      source: "feature/demo",
      mergeRequests: [
        {
          target: "dev",
          title: "merge(x): merge feature/demo into dev",
          body: "## Summary\n",
          file: "/w/memory-bank/intents/x/merge-request.md",
        },
      ],
    });
    expect(plan.map((step) => step.argv)).toEqual([
      [
        "git",
        "push",
        "origin",
        "refs/heads/feature/demo:refs/heads/feature/demo",
      ],
      [
        "gh",
        "pr",
        "create",
        "--base",
        "dev",
        "--head",
        "feature/demo",
        "--title",
        "merge(x): merge feature/demo into dev",
        "--body-file",
        "/w/memory-bank/intents/x/merge-request.md",
      ],
    ]);
    expect(plan.map((step) => step.kind)).toEqual([
      "push-branch",
      "merge-request",
    ]);
    expect(plan[1]?.target).toBe("dev");
  });

  it("prepare-and-publish-pr EC-4 a release plan pushes the branch, then the tag, then opens the MR/PR to main and the one to dev", () => {
    const plan = buildPublishPlan({
      remote: "origin",
      prTool: "gh",
      source: "release/1.2.0",
      tag: "v1.2.0",
      mergeRequests: [
        {
          target: "main",
          title: TITLE_MAIN,
          body: "b\n",
          file: "/w/to-main.md",
        },
        { target: "dev", title: TITLE_DEV, body: "b\n", file: "/w/to-dev.md" },
      ],
    });
    expect(plan.map((step) => step.kind)).toEqual([
      "push-branch",
      "push-tag",
      "merge-request",
      "merge-request",
    ]);
    expect(plan[0]?.argv).toEqual([
      "git",
      "push",
      "origin",
      "refs/heads/release/1.2.0:refs/heads/release/1.2.0",
    ]);
    expect(plan[1]?.argv).toEqual([
      "git",
      "push",
      "origin",
      "refs/tags/v1.2.0",
    ]);
    expect(plan[2]?.argv.slice(0, 5)).toEqual([
      "gh",
      "pr",
      "create",
      "--base",
      "main",
    ]);
    expect(plan[3]?.argv.slice(0, 5)).toEqual([
      "gh",
      "pr",
      "create",
      "--base",
      "dev",
    ]);
  });

  it("prepare-and-publish-pr EC-4 the remote name of the configuration is used in the pushes", () => {
    const plan = buildPublishPlan({
      remote: "upstream",
      prTool: "gh",
      source: "feature/demo",
      tag: "v1.0.0",
      mergeRequests: [],
    });
    expect(plan.map((step) => step.argv[2])).toEqual(["upstream", "upstream"]);
  });

  it("prepare-and-publish-pr EC-4 a pr_tool named glab gets the mr create shape with the body as the description", () => {
    const plan = buildPublishPlan({
      remote: "origin",
      prTool: "/opt/bin/glab",
      source: "feature/demo",
      mergeRequests: [
        {
          target: "dev",
          title: "merge(x): merge feature/demo into dev",
          body: "## Summary\n\nText.\n",
          file: "/w/merge-request.md",
        },
      ],
    });
    expect(plan[1]?.argv).toEqual([
      "/opt/bin/glab",
      "mr",
      "create",
      "--target-branch",
      "dev",
      "--source-branch",
      "feature/demo",
      "--title",
      "merge(x): merge feature/demo into dev",
      "--description",
      "## Summary\n\nText.\n",
    ]);
  });

  it("prepare-and-publish-pr AC-4 no step pushes to the target branch of an MR/PR", () => {
    const plan = buildPublishPlan({
      remote: "origin",
      prTool: "gh",
      source: "hotfix/x",
      tag: "v1.2.1",
      mergeRequests: [
        { target: "main", title: "t", body: "b", file: "/w/to-main.md" },
        { target: "dev", title: "t", body: "b", file: "/w/to-dev.md" },
      ],
    });
    const pushes = plan
      .filter((step) => step.argv[0] === "git")
      .map((step) => step.argv.join(" "));
    expect(pushes).toEqual([
      "git push origin refs/heads/hotfix/x:refs/heads/hotfix/x",
      "git push origin refs/tags/v1.2.1",
    ]);
    expect(pushes.join("\n")).not.toMatch(/refs\/heads\/(main|dev)\b/);
  });
});
