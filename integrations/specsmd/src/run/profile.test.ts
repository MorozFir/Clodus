// EN: Tests of the permission profile written by `aidlc-run start` (story worker-permission-profile AC-1..AC-3, runner
// EN: side): file and settings form per bolt type, write paths inside the worktree, allowed and denied commands, and how
// EN: each backend carries the profile.
// RU: Тесты профиля разрешений, который пишет `aidlc-run start` (история worker-permission-profile AC-1..AC-3, сторона
// RU: исполнителя): файл и форма настроек для каждого типа болта, пути записи внутри worktree, разрешенные и запрещенные
// RU: команды и то, как каждый бэкенд несет профиль.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { REPOSITORY_ROOT } from "../shared/test-helpers.js";
import {
  B,
  BOLT_OF_TYPE,
  BOLT_TYPES,
  INTENT,
  cleanupTempDirs,
  field,
  makeRunFixture,
  ownedPathOf,
  profilePath,
  startBolt,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

interface Profile {
  readonly allow: string[];
  readonly deny: string[];
  readonly defaultMode: unknown;
}

function readProfile(path: unknown): Profile {
  expect(typeof path).toBe("string");
  expect(existsSync(String(path))).toBe(true);
  const parsed = JSON.parse(readFileSync(String(path), "utf8")) as {
    permissions?: { allow?: unknown; deny?: unknown; defaultMode?: unknown };
  };
  const permissions = parsed.permissions ?? {};
  expect(Array.isArray(permissions.allow)).toBe(true);
  expect(Array.isArray(permissions.deny)).toBe(true);
  return {
    allow: (permissions.allow ?? []) as string[],
    deny: (permissions.deny ?? []) as string[],
    defaultMode: permissions.defaultMode,
  };
}

const WRITE_RULE = /^(Edit|Write|MultiEdit|NotebookEdit)\(/;
const bash = (rules: readonly string[]): string[] =>
  rules.filter((rule) => rule.startsWith("Bash("));
const someRule = (rules: readonly string[], text: string): boolean =>
  rules.some((rule) => rule.includes(text));

describe("permission profile of a started run", () => {
  it("worker-permission-profile#AC-1 every bolt type gets run/permissions.json in the settings form with dontAsk and the result points to it", async () => {
    for (const type of BOLT_TYPES) {
      const fixture = makeRunFixture();
      const bolt = BOLT_OF_TYPE[type];
      const result = await startBolt(fixture, bolt, "subagent");
      expect(result["permission_profile"], type).toBe(
        profilePath(fixture.root, bolt),
      );
      const profile = readProfile(result["permission_profile"]);
      expect(profile.defaultMode, type).toBe("dontAsk");
      expect(profile.allow.length, type).toBeGreaterThan(0);
      expect(profile.deny.length, type).toBeGreaterThan(0);
      expect(
        [...profile.allow, ...profile.deny].every(
          (rule) => typeof rule === "string",
        ),
        type,
      ).toBe(true);
    }
  });

  it("worker-permission-profile#AC-2 write rules stay inside the worktree for the bolt directory, the owned paths and the unit directory", async () => {
    const fixture = makeRunFixture();
    const result = await startBolt(fixture, B.long, "orca");
    const worktree = String(result["worktree"]);
    const profile = readProfile(result["permission_profile"]);
    const writes = profile.allow.filter((rule) => WRITE_RULE.test(rule));
    expect(writes.length).toBeGreaterThan(0);
    for (const rule of writes) {
      expect(rule).toContain(worktree);
    }
    expect(someRule(writes, `${worktree}/memory-bank/bolts/${B.long}`)).toBe(
      true,
    );
    expect(someRule(writes, `${worktree}/${ownedPathOf(B.long)}`)).toBe(true);
    expect(
      someRule(writes, `${worktree}/memory-bank/intents/${INTENT}/units/core`),
    ).toBe(true);
    expect(
      someRule(
        writes,
        `${worktree}/memory-bank/intents/${INTENT}/requirements.md`,
      ),
    ).toBe(false);
    expect(profile.allow).not.toContain("Edit");
    expect(profile.allow).not.toContain("Write");
  });

  it("worker-permission-profile#AC-2 commands of the verification profile, the toolkit and local git are allowed; push, gh, human-only gate commands and guarded writes are denied", async () => {
    const fixture = makeRunFixture();
    const result = await startBolt(fixture, B.long, "orca");
    const profile = readProfile(result["permission_profile"]);
    const allowed = bash(profile.allow);
    for (const command of [
      "npm run build -w integrations/specsmd",
      "npm run typecheck -w integrations/specsmd",
      "npm run lint -w integrations/specsmd",
      "npx vitest run",
      "aidlc-git",
      "aidlc-gate",
      "aidlc-models",
      "aidlc-run ask",
      "aidlc-run finish",
      "git add",
      "git commit",
      "git status",
      "git diff",
      "git log",
    ]) {
      expect(someRule(allowed, command), command).toBe(true);
    }
    expect(someRule(allowed, "aidlc-run start")).toBe(false);
    expect(allowed).not.toContain("Bash(aidlc-run:*)");
    expect(allowed).not.toContain("Bash");
    expect(allowed).not.toContain("Bash(*)");
    expect(someRule(allowed, "git push")).toBe(false);
    const denied = bash(profile.deny);
    expect(denied.some((rule) => rule.startsWith("Bash(git push"))).toBe(true);
    expect(denied.some((rule) => rule.startsWith("Bash(gh"))).toBe(true);
    for (const command of [
      "checkpoint",
      "resume",
      "abort",
      "budget",
      "finding accept",
      "conflict resolve",
      "lock --upstream",
    ]) {
      expect(someRule(denied, `aidlc-gate ${command}`), command).toBe(true);
      expect(
        someRule(denied, `integrations/specsmd/bin/aidlc-gate ${command}`),
        `launcher ${command}`,
      ).toBe(true);
    }
    const guarded = profile.deny.filter((rule) => WRITE_RULE.test(rule));
    expect(someRule(guarded, "verification")).toBe(true);
    expect(someRule(guarded, ".claude")).toBe(true);
    expect(someRule(guarded, "run-state.json")).toBe(true);
  });

  it("worker-permission-profile#AC-3 an Orca start carries the profile and AIDLC_ROLE=worker in the launch of the worker", async () => {
    const fixture = makeRunFixture();
    const result = await startBolt(fixture, B.short, "orca");
    const prepare = field(result, "launch")["prepare"] as string[] | undefined;
    const command = prepare?.[prepare.indexOf("--command") + 1] ?? "";
    expect(command).toContain("AIDLC_ROLE=worker AIDLC_BACKEND=orca");
    expect(command).toContain("--permission-mode dontAsk");
    expect(command).toContain(
      `--settings '${profilePath(fixture.root, B.short)}'`,
    );
  });

  it("worker-permission-profile#AC-3 a subagent spawn carries the bolt worker agent type whose definition sets tools and permissionMode dontAsk", async () => {
    const fixture = makeRunFixture();
    const result = await startBolt(fixture, B.short, "subagent");
    const spawn = field(result, "spawn");
    expect(spawn["agent_type"]).toBe("aidlc-bolt-worker");
    const file = join(
      REPOSITORY_ROOT,
      ".claude",
      "agents",
      "aidlc-bolt-worker.md",
    );
    expect(existsSync(file)).toBe(true);
    const text = existsSync(file) ? readFileSync(file, "utf8") : "";
    const frontmatter = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? "";
    const definition = (parse(frontmatter) ?? {}) as Record<string, unknown>;
    expect(definition["name"]).toBe("aidlc-bolt-worker");
    expect(definition["permissionMode"]).toBe("dontAsk");
    expect(definition["tools"]).toBeDefined();
  });
});
