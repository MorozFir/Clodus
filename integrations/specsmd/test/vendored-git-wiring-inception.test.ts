// EN: Wiring of the vendored inception skills to the `aidlc-git` command surface (stories wire-inception-skills).
// RU: Подключение вендоренных навыков inception к командам `aidlc-git` (история wire-inception-skills).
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

// EN: Text of every `aidlc-git <prefix>` call: from the program name to the end of the line.
// RU: Текст каждого вызова `aidlc-git <prefix>`: от имени программы до конца строки.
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

// EN: Options that the real command accepts, read from its `--help` output.
// RU: Опции, которые принимает настоящая команда, прочитанные из ее вывода `--help`.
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

function optionsOf(call: string): string[] {
  return [...call.matchAll(/(?:^|[\s[])--([a-z][a-z-]*)/g)].map(
    (match) => match[1] ?? "",
  );
}

function expectAccepted(calls: string[], command: string[], label: string) {
  expect(
    calls.length,
    `${label}: calls of ${command.join(" ")}`,
  ).toBeGreaterThan(0);
  const accepted = acceptedOptions(command);
  for (const call of calls) {
    for (const option of optionsOf(call)) {
      expect(accepted.has(option), `${label}: --${option} in "${call}"`).toBe(
        true,
      );
    }
  }
}

function indexAfter(text: string, pattern: RegExp, from: number): number {
  const rest = text.slice(Math.max(from, 0));
  const match = pattern.exec(rest);
  return match === null ? -1 : Math.max(from, 0) + match.index;
}

const COMMIT_INCEPTION =
  /aidlc-git commit --intent \S+ --stage inception --summary "[^"\n]+"/;

describe("inception skills call aidlc-git", () => {
  test("intent-create calls id new, id check and topic start in that order", () => {
    const text = readFlow("skills/inception/intent-create.md");
    const idNew = text.search(/aidlc-git id new --kind intent --slug \S+/);
    const idCheck = text.search(/aidlc-git id check --kind intent --id \S+/);
    const topicStart = text.search(
      /aidlc-git topic start --type \S+ --name \S+ --intent \S+/,
    );
    expect(idNew, "id new call").toBeGreaterThanOrEqual(0);
    expect(idCheck, "id check call").toBeGreaterThan(idNew);
    expect(topicStart, "topic start call").toBeGreaterThan(idCheck);
    // EN: Artifacts are created in the inception worktree that `topic start` prints.
    // RU: Артефакты создаются в worktree inception, который печатает `topic start`.
    const afterTopic = text.slice(topicStart);
    expect(afterTopic).toMatch(/inception worktree/i);
    expect(afterTopic).toMatch(/git:/);
    expectAccepted(callsOf(text, "id new"), ["id", "new"], "intent-create");
    expectAccepted(callsOf(text, "id check"), ["id", "check"], "intent-create");
    expectAccepted(
      callsOf(text, "topic start"),
      ["topic", "start"],
      "intent-create",
    );
  });

  test("requirements, units, story-create and bolt-plan check ids and commit at their checkpoints", () => {
    // EN: requirements commits after the approval step (Checkpoint 2); no id is created there.
    // RU: requirements делает коммит после шага одобрения (Checkpoint 2); id там не создаются.
    const requirements = readFlow("skills/inception/requirements.md");
    const approvalStep = requirements.indexOf(
      "### Step 4: Requirements Review",
    );
    expect(approvalStep, "requirements step 4").toBeGreaterThanOrEqual(0);
    const requirementsCommit = requirements.search(COMMIT_INCEPTION);
    expect(requirementsCommit, "requirements commit").toBeGreaterThan(
      approvalStep,
    );
    expectAccepted(callsOf(requirements, "commit"), ["commit"], "requirements");

    const cases = [
      {
        file: "skills/inception/units.md",
        documentStep: "### 7. Document Units",
        check: /aidlc-git id check --kind unit --id \S+ --intent \S+/,
      },
      {
        file: "skills/inception/story-create.md",
        documentStep: "### 5. Document Stories",
        check:
          /aidlc-git id check --kind story --id \S+ --intent \S+ --unit \S+/,
      },
      {
        file: "skills/inception/bolt-plan.md",
        documentStep: "### 7. Create Bolt Instance Files",
        check: /aidlc-git id check --kind bolt --id \S+ --intent \S+/,
      },
    ];
    for (const { file, documentStep, check } of cases) {
      const text = readFlow(file);
      const step = text.indexOf(documentStep);
      expect(step, `${file}: ${documentStep}`).toBeGreaterThanOrEqual(0);
      const checkAt = text.search(check);
      expect(checkAt, `${file}: id check call`).toBeGreaterThanOrEqual(0);
      const commitAt = text.search(COMMIT_INCEPTION);
      expect(commitAt, `${file}: commit after the id check`).toBeGreaterThan(
        checkAt,
      );
      expect(commitAt, `${file}: commit after ${documentStep}`).toBeGreaterThan(
        step,
      );
      expectAccepted(callsOf(text, "id check"), ["id", "check"], file);
      expectAccepted(callsOf(text, "commit"), ["commit"], file);
    }

    // EN: bolt-plan takes new bolt ids from `id new` with the unit and intent options.
    // RU: bolt-plan получает новые id болтов из `id new` с опциями unit и intent.
    const boltPlan = readFlow("skills/inception/bolt-plan.md");
    expect(boltPlan).toMatch(
      /aidlc-git id new --kind bolt --slug \S+ --unit \S+ --intent \S+/,
    );
    expectAccepted(callsOf(boltPlan, "id new"), ["id", "new"], "bolt-plan");
  });

  test("review integrates the inception stage after Checkpoint 4", () => {
    const text = readFlow("skills/inception/review.md");
    const readyStep = text.indexOf("### Step 7: Ready for Construction");
    expect(readyStep, "review step 7").toBeGreaterThanOrEqual(0);
    const commitAt = text.search(COMMIT_INCEPTION);
    const integrate = indexAfter(
      text,
      /aidlc-git integrate --intent \S+ --stage inception --summary "[^"\n]+"/,
      readyStep,
    );
    expect(integrate, "integrate call after Checkpoint 4").toBeGreaterThan(
      readyStep,
    );
    expect(
      commitAt,
      "inception commit before integrate",
    ).toBeGreaterThanOrEqual(0);
    expect(commitAt).toBeLessThan(integrate);
    // EN: `integrate --stage` is a removed form; the skill text is rewritten by a later change.
    // RU: `integrate --stage` — удаленная форма; текст навыка переписывается более поздним изменением.
    expectAccepted(callsOf(text, "commit"), ["commit"], "review");
  });

  test("patch git-workflow-wiring is listed and aidlc-sync verify exits 0", () => {
    const upstream = readFileSync(
      join(REPOSITORY_ROOT, "third_party", "specsmd", "UPSTREAM.yaml"),
      "utf8",
    );
    expect(upstream).toMatch(/^\s*-\s+id:\s+git-workflow-wiring\s*$/m);
    const result = spawnSync(
      join(REPOSITORY_ROOT, "integrations", "specsmd", "bin", "aidlc-sync"),
      ["verify"],
      { cwd: REPOSITORY_ROOT, encoding: "utf8" },
    );
    const output = result.stdout + result.stderr;
    expect(output).toMatch(/patch git-workflow-wiring: ok/);
    expect(output).not.toMatch(/mismatch|differs/i);
    expect(result.status).toBe(0);
  });
});
