// EN: Commit rules in `master/project-init` and the commit steps of the skills (story wire-project-init-commit-rules).
// RU: Правила коммитов в `master/project-init` и шаги коммита в навыках (история wire-project-init-commit-rules).
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import { afterEach, describe, expect, test } from "vitest";
import {
  REPOSITORY_ROOT,
  cleanupTempDirs,
  gitTestEnv,
  makeRepo,
} from "../src/shared/test-helpers.js";

const FLOW = join(REPOSITORY_ROOT, ".specsmd", "aidlc");
const GIT_BIN = join(
  REPOSITORY_ROOT,
  "integrations",
  "specsmd",
  "bin",
  "aidlc-git",
);
// EN: Built entry point, so that the command runs in a temporary repository outside this work tree.
// RU: Собранная точка входа, чтобы команда работала во временном репозитории вне этого рабочего дерева.
const GIT_ENTRY = join(
  REPOSITORY_ROOT,
  "integrations",
  "specsmd",
  "dist",
  "bin",
  "aidlc-git.js",
);
const GLOBAL_OPTIONS = new Set(["json", "log-level", "help"]);

afterEach(() => {
  cleanupTempDirs();
});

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
  const result = spawnSync(GIT_BIN, [...command, "--help"], {
    cwd: REPOSITORY_ROOT,
    encoding: "utf8",
  });
  const names = new Set<string>(GLOBAL_OPTIONS);
  for (const match of result.stdout.matchAll(/^\s+--([a-z][a-z-]*)/gm)) {
    names.add(match[1] ?? "");
  }
  return names;
}

function optionsOf(call: string): string[] {
  return [...call.matchAll(/(?:^|[\s[])--([a-z][a-z-]*)/g)].map(
    (match) => match[1] ?? "",
  );
}

// EN: The "Commit rules" step of project-init: from its heading to the next heading of the same or a higher level.
// RU: Шаг "Commit rules" project-init: от его заголовка до следующего заголовка того же или более высокого уровня.
function commitRulesStep(text: string): string {
  const heading = /^(#{2,4}) .*Commit rules.*$/im.exec(text);
  if (heading === null) {
    return "";
  }
  const level = (heading[1] ?? "###").length;
  const rest = text.slice(heading.index + heading[0].length);
  const next = new RegExp(`^#{1,${String(level)}} `, "m").exec(rest);
  return next === null ? rest : rest.slice(0, next.index);
}

interface CliDefaults {
  readonly types: string[];
  readonly scope: string;
  readonly forbidden_patterns: string[];
  readonly language: string;
  readonly style: string;
  readonly convention: string;
}

// EN: Defaults as written by the real `config init` into a temporary repository, and the code of a second run.
// RU: Значения по умолчанию, записанные настоящим `config init` во временный репозиторий, и код второго запуска.
function cliDefaults(): {
  defaults: CliDefaults;
  secondRunStatus: number | null;
} {
  const repo = makeRepo();
  const env = gitTestEnv();
  const first = spawnSync("node", [GIT_ENTRY, "config", "init"], {
    cwd: repo,
    encoding: "utf8",
    env,
  });
  expect(first.status, first.stdout + first.stderr).toBe(0);
  const written = parseYaml(
    readFileSync(join(repo, "memory-bank", "git.yaml"), "utf8"),
  ) as { commit: CliDefaults };
  const second = spawnSync("node", [GIT_ENTRY, "config", "init"], {
    cwd: repo,
    encoding: "utf8",
    env,
  });
  return { defaults: written.commit, secondRunStatus: second.status };
}

const RULE_NAMES = [
  "convention",
  "types",
  "scope",
  "body_required",
  "forbidden_patterns",
  "language",
  "style",
];

describe("project-init commit rules", () => {
  test("project-init asks for the seven commit rules and shows each default", () => {
    const { defaults } = cliDefaults();
    const step = commitRulesStep(readFlow("skills/master/project-init.md"));
    expect(step.length, "Commit rules step").toBeGreaterThan(0);
    for (const name of RULE_NAMES) {
      expect(step, `rule ${name}`).toContain(name);
    }
    expect(step).toContain(defaults.convention);
    for (const type of defaults.types) {
      expect(step, `default type ${type}`).toMatch(
        new RegExp(`(?<![A-Za-z-])${type}(?![A-Za-z-])`),
      );
    }
    expect(step).toMatch(new RegExp(`\\b${defaults.scope}\\b`));
    expect(step).toMatch(/body_required[^\n]*(false|no\b|not required)/i);
    for (const pattern of defaults.forbidden_patterns) {
      expect(step, `default pattern ${pattern}`).toContain(pattern);
    }
    expect(step).toMatch(new RegExp(`\\b${defaults.language}\\b`));
    const firstSentence = defaults.style.split(".")[0] ?? "";
    expect(firstSentence.length).toBeGreaterThan(10);
    expect(step.replace(/\s+/g, " ")).toContain(firstSentence);
    expect(step).toMatch(/default/i);
  });

  test("project-init names the config init call and keeps an existing git.yaml", () => {
    const { secondRunStatus } = cliDefaults();
    expect(secondRunStatus).not.toBe(0);
    const step = commitRulesStep(readFlow("skills/master/project-init.md"));
    expect(step.length, "Commit rules step").toBeGreaterThan(0);
    const calls = callsOf(step, "config init");
    expect(calls.length, "config init call").toBeGreaterThan(0);
    const named = new Set(calls.flatMap(optionsOf));
    for (const option of [
      "commit-type",
      "scope",
      "body-required",
      "forbidden-pattern",
      "language",
      "style",
    ]) {
      expect(named.has(option), `--${option} in the call`).toBe(true);
    }
    const accepted = acceptedOptions(["config", "init"]);
    for (const option of named) {
      expect(accepted.has(option), `--${option} accepted by the CLI`).toBe(
        true,
      );
    }
    expect(step).toMatch(/memory-bank\/git\.yaml/);
    expect(step).toMatch(/existing[^\n]*kept|kept[^\n]*existing|keeps/i);
    expect(step).toMatch(new RegExp(`\\b${String(secondRunStatus)}\\b`));
  });

  test("commit steps of inception and construction skills read git diff --cached and follow commit.style and commit.language", () => {
    const files = [
      "skills/inception/requirements.md",
      "skills/inception/units.md",
      "skills/inception/story-create.md",
      "skills/inception/bolt-plan.md",
      "skills/construction/bolt-start.md",
    ];
    for (const file of files) {
      const text = readFlow(file);
      const commit = text.search(/aidlc-git commit --intent /);
      expect(commit, `${file}: aidlc-git commit call`).toBeGreaterThanOrEqual(
        0,
      );
      const before = text.slice(0, commit);
      const add = before.lastIndexOf("git add");
      expect(add, `${file}: git add before the commit`).toBeGreaterThanOrEqual(
        0,
      );
      const staged = before.slice(add);
      expect(staged, `${file}: diff after git add`).toContain(
        "git diff --cached",
      );
      expect(staged, `${file}: style`).toContain("commit.style");
      expect(staged, `${file}: language`).toContain("commit.language");
      expect(staged, `${file}: config file`).toContain("memory-bank/git.yaml");
      expect(
        staged.indexOf("git diff --cached"),
        `${file}: diff is read before the summary is written`,
      ).toBeLessThan(staged.indexOf("commit.style"));
    }
  });

  test("aidlc-sync verify passes with the wiring patch", () => {
    const result = spawnSync(
      join(REPOSITORY_ROOT, "integrations", "specsmd", "bin", "aidlc-sync"),
      ["verify"],
      { cwd: REPOSITORY_ROOT, encoding: "utf8" },
    );
    const output = result.stdout + result.stderr;
    expect(output).toMatch(/patch git-workflow-wiring: ok/);
    expect(output).toMatch(/drift: 0/);
    expect(output).toMatch(/result: OK/);
    expect(result.status).toBe(0);
  });
});
