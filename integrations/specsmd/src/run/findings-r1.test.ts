// EN: Repro tests of the run-module findings of verification round 1: git output files of a worker, allow rules of the
// EN: verification commands, `aidlc-run finish` of another bolt, a failure after the git step, a non-alias model for a
// EN: subagent, the launch of a client other than claude-code, the bolt-start sequence, comments, the decision record and the
// EN: worker marker texts.
// RU: Тесты воспроизведения замечаний модуля исполнителя раунда проверки 1: выходные файлы git у рабочего, правила
// RU: разрешения команд проверки, `aidlc-run finish` чужого болта, сбой после шага git, модель-не-псевдоним для
// RU: субагента, запуск клиента, отличного от claude-code, последовательность bolt-start, комментарии, запись решения и тексты маркера
// RU: рабочего.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { commitAll } from "../git/test-helpers.js";
import { preToolUse } from "../hook/pre-tool-use.js";
import { bashTool, makeEnv } from "../hook/test-helpers.js";
import type { HookDecision } from "../hook/types.js";
import { PACKAGE_ROOT, REPOSITORY_ROOT } from "../shared/test-helpers.js";
import {
  B,
  cleanupTempDirs,
  field,
  hasBoltBranch,
  makeFakeExec,
  makeRunFixture,
  modelRulesYaml,
  resultOf,
  runRun,
  startBolt,
  type RunFixture,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

function repositoryText(relative: string): string {
  return readFileSync(join(REPOSITORY_ROOT, relative), "utf8");
}

function orcaVars(
  fixture: RunFixture,
  bolt: string,
): Readonly<Record<string, string>> {
  return {
    AIDLC_ROLE: "worker",
    AIDLC_BACKEND: "orca",
    AIDLC_BOLT: bolt,
    AIDLC_COORDINATOR_ROOT: fixture.root,
  };
}

async function workerBash(
  fixture: RunFixture,
  bolt: string,
  worktree: string,
  command: string,
): Promise<HookDecision> {
  return preToolUse(bashTool(worktree, command), {
    ...makeEnv(),
    vars: orcaVars(fixture, bolt),
  });
}

function reasonOf(decision: HookDecision): string {
  return decision.kind === "deny" ? decision.reason : "";
}

function bashRules(profilePath: unknown): string[] {
  const profile = JSON.parse(readFileSync(String(profilePath), "utf8")) as {
    permissions?: { allow?: string[] };
  };
  return (profile.permissions?.allow ?? []).filter((rule) =>
    rule.startsWith("Bash("),
  );
}

// EN: Command prefix of a `Bash(<prefix>:*)`, `Bash(<prefix> *)` or `Bash(<command>)` rule.
// RU: Префикс команды правила `Bash(<prefix>:*)`, `Bash(<prefix> *)` или `Bash(<command>)`.
function rulePrefix(rule: string): { prefix: string; exact: boolean } {
  const inner = rule.slice("Bash(".length, -1);
  if (inner.endsWith(":*")) {
    return { prefix: inner.slice(0, -2), exact: false };
  }
  if (inner.endsWith(" *")) {
    return { prefix: inner.slice(0, -2), exact: false };
  }
  return { prefix: inner, exact: true };
}

// EN: True when a rule of the profile allows the command as the client's prefix matcher does (word boundary).
// RU: True, если правило профиля разрешает команду так, как это делает префиксное сопоставление клиента (граница слова).
function allowedByRules(rules: readonly string[], command: string): boolean {
  return rules.some((rule) => {
    const { prefix, exact } = rulePrefix(rule);
    return exact
      ? command === prefix
      : command === prefix || command.startsWith(`${prefix} `);
  });
}

describe("worker profile findings of round 1", () => {
  it("f-dad656d40527 git diff, log and show with --output are denied to a worker like a redirect", async () => {
    const fixture = makeRunFixture();
    const result = await startBolt(fixture, B.long, "orca");
    const worktree = String(result["worktree"]);
    const plain = await workerBash(fixture, B.long, worktree, "git log -1");
    expect(plain.kind, reasonOf(plain)).toBe("allow");
    for (const command of [
      `git log -1 --format=%B --output=${fixture.root}/.claude/settings.json`,
      `git diff --output=${worktree}/memory-bank/bolts/${B.long}/verification/state.json`,
      `git show HEAD --output /tmp/aidlc-worker-output.txt`,
      `git log --outp=${worktree}/../outside.txt`,
    ]) {
      const decision = await workerBash(fixture, B.long, worktree, command);
      expect(decision.kind, command).toBe("deny");
    }
  });

  it("f-dd984416c562 verification allow rules stop at the first option, so ordinary test and build forms are allowed", async () => {
    const fixture = makeRunFixture();
    const result = await startBolt(fixture, B.long, "orca");
    const worktree = String(result["worktree"]);
    const rules = bashRules(result["permission_profile"]);
    for (const command of [
      "npx vitest run src/run/start.test.ts",
      "npm run build",
      "npm run typecheck",
    ]) {
      expect(allowedByRules(rules, command), command).toBe(true);
      const decision = await workerBash(fixture, B.long, worktree, command);
      expect(decision.kind, `${command}: ${reasonOf(decision)}`).toBe("allow");
    }
  });

  it("f-1b8a42f03ad4 a worker cannot run aidlc-run finish for another bolt", async () => {
    const fixture = makeRunFixture();
    const own = await startBolt(fixture, B.long, "orca");
    await startBolt(fixture, B.short, "subagent");
    const worktree = String(own["worktree"]);
    const command = `aidlc-run finish ${B.short} --outcome completed`;
    expect(allowedByRules(bashRules(own["permission_profile"]), command)).toBe(
      false,
    );
    const decision = await workerBash(fixture, B.long, worktree, command);
    expect(decision.kind).toBe("deny");
  });
});

describe("start findings of round 1", () => {
  it("f-150c131b5d80 a failure after the git step leaves no worktree and branch behind unless the error names them", async () => {
    const fixture = makeRunFixture();
    const file = join(
      fixture.root,
      "memory-bank",
      "bolts",
      B.simple,
      "bolt.md",
    );
    const text = readFileSync(file, "utf8");
    const end = text.indexOf("\n---", 3);
    writeFileSync(
      file,
      `${text.slice(0, end)}\nverification:\n  profile: no-such-profile${text.slice(end)}`,
    );
    commitAll(fixture.root, "add an invalid verification override");
    const fake = makeFakeExec(fixture);
    const run = await runRun(
      fixture,
      ["start", B.simple, "--backend", "subagent", "--json"],
      { exec: fake.exec },
    );
    expect(run.code).not.toBe(0);
    const branch = `bolt/${B.simple}`;
    const worktree = join(fixture.env.root, `bolt-${B.simple}`);
    const left = hasBoltBranch(fixture, B.simple);
    const named = run.stderr.includes(branch) && run.stderr.includes(worktree);
    expect(
      !left || named,
      `branch left: ${String(left)}; stderr: ${run.stderr}`,
    ).toBe(true);
  });

  it("f-8fea661a413d a model id that is not a native alias makes subagent unavailable", async () => {
    const fixture = makeRunFixture();
    writeFileSync(
      join(fixture.root, "memory-bank", "model-selection.yaml"),
      modelRulesYaml().replace(
        "standard: { models: [sonnet] }",
        "standard: { models: [claude-sonnet-4-5] }",
      ),
    );
    commitAll(fixture.root, "pin a full model id");
    const fake = makeFakeExec(fixture);
    const auto = await runRun(
      fixture,
      ["start", B.short, "--dry-run", "--json"],
      {
        exec: fake.exec,
      },
    );
    expect(auto.code, auto.stderr).toBe(0);
    expect(resultOf(auto)["model"]).toBe("claude-sonnet-4-5");
    expect(resultOf(auto)["backend"]).not.toBe("subagent");
    const forced = await runRun(
      fixture,
      ["start", B.short, "--backend", "subagent", "--dry-run", "--json"],
      { exec: fake.exec },
    );
    expect(forced.code).toBe(3);
    expect(field(resultOf(forced), "spawn")["model"]).toBeUndefined();
  });

  it("f-ed8fdc8a2100 a client other than claude-code gets the single-step worker-start with its orca agent and no claude command", async () => {
    const fixture = makeRunFixture({ client: "codex" });
    const fake = makeFakeExec(fixture);
    const run = await runRun(
      fixture,
      ["start", B.short, "--dry-run", "--json"],
      {
        exec: fake.exec,
      },
    );
    expect(run.code, run.stderr).toBe(0);
    const result = resultOf(run);
    expect(result).toMatchObject({
      backend: "orca",
      rule: "non-claude-client",
    });
    const launch = field(result, "launch");
    expect(launch["prepare"]).toBeUndefined();
    expect(launch["argv"]).toEqual([
      "orca-ide",
      "orchestration",
      "worker-start",
      "--agent",
      "codex",
      "--model",
      "codex-standard",
      "--effort",
      "medium",
      "--worktree",
      `path:${String(result["worktree"])}`,
      "--spec",
      String(result["brief"]),
    ]);
    expect(JSON.stringify(launch)).not.toMatch(/\bclaude\b/);
    const notes = Array.isArray(result["notes"])
      ? (result["notes"] as unknown[])
      : [];
    expect(
      notes.includes("profile_enforced: false") ||
        result["profile_enforced"] === false,
    ).toBe(true);
  });
});

describe("text findings of round 1", () => {
  it("f-8721246c9b35 bolt-start leaves the start of a planned bolt to aidlc-run start before any aidlc-git bolt start", () => {
    const skill = repositoryText(
      ".specsmd/aidlc/skills/construction/bolt-start.md",
    );
    const step6 = skill.slice(skill.indexOf("### 6."), skill.indexOf("### 7."));
    expect(step6).toContain("aidlc-run start");
    const run = skill.indexOf("aidlc-run start");
    const git = skill.indexOf("aidlc-git bolt start");
    expect(run).toBeGreaterThanOrEqual(0);
    expect(git < 0 || run < git).toBe(true);
  });

  it("f-3f34018bbb0c no production comment of the run module names the client product", () => {
    const dir = join(PACKAGE_ROOT, "src", "run");
    const files = [
      ...readdirSync(dir).map((name) => name),
      ...readdirSync(join(dir, "scheduler")).map((name) => `scheduler/${name}`),
      ...readdirSync(join(dir, "questions")).map((name) => `questions/${name}`),
    ].filter(
      (name) =>
        name.endsWith(".ts") &&
        !name.endsWith(".test.ts") &&
        !name.endsWith("test-helpers.ts"),
    );
    const offenders: string[] = [];
    for (const name of files) {
      readFileSync(join(dir, name), "utf8")
        .split("\n")
        .forEach((line, index) => {
          const comment = /^\s*(\/\/|\*|\/\*\*)/.test(line);
          if (comment && /C[l]aude Code/.test(line)) {
            offenders.push(`${name}:${String(index + 1)}`);
          }
        });
    }
    expect(offenders).toEqual([]);
  });

  it("f-e2083d25ff82 the decision record records the residual risk of the worker marker", () => {
    const record = repositoryText(
      "memory-bank/bolts/bolt-execution-runner-44ef99e2/delegation-decision.md",
    );
    expect(record).toMatch(/residual risk/i);
    expect(record).toMatch(/interpreter/i);
    expect(record).toContain("AIDLC_ROLE");
  });

  it("f-b87c3019fe82 the bolt worker definition and the briefs give the D2 prefix and protect AIDLC_BACKEND", async () => {
    const definition = repositoryText(".claude/agents/aidlc-bolt-worker.md");
    expect(definition).not.toContain("export AIDLC_ROLE=worker; cd");
    expect(definition).toContain(
      "export AIDLC_ROLE=worker AIDLC_BACKEND=subagent; cd ",
    );
    const neverLines = (text: string): string[] =>
      text
        .replace(/\n\s+/g, " ")
        .split("\n")
        .filter((line) => /Never unset/i.test(line));
    expect(neverLines(definition).length).toBeGreaterThan(0);
    for (const line of neverLines(definition)) {
      expect(line).toContain("AIDLC_BACKEND");
    }
    const orcaFixture = makeRunFixture();
    const orca = await startBolt(orcaFixture, B.simple, "orca");
    const orcaBrief = readFileSync(String(orca["brief"]), "utf8");
    const marker = orcaBrief.slice(
      orcaBrief.indexOf("## Worker marker"),
      orcaBrief.indexOf("## Rules"),
    );
    expect(marker).toContain("AIDLC_BACKEND=orca");
    const subagentFixture = makeRunFixture();
    const subagent = await startBolt(subagentFixture, B.simple, "subagent");
    const subagentBrief = readFileSync(String(subagent["brief"]), "utf8");
    expect(neverLines(subagentBrief).length).toBeGreaterThan(0);
    for (const line of neverLines(subagentBrief)) {
      expect(line).toContain("AIDLC_BACKEND");
    }
  });
});
