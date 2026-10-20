// EN: Tests of the Orca launch builder (runner-plan PC-10; bolt-runner-contract EC-2, EC-3; stage-delegation-reconcile
// EN: AC-3; worker-permission-profile AC-3, Orca half). The shell string of `--command` is split by `sh`.
// RU: Тесты построителя запуска Orca (runner-plan PC-10; bolt-runner-contract EC-2, EC-3; stage-delegation-reconcile
// RU: AC-3; worker-permission-profile AC-3, половина Orca). Строку оболочки `--command` разбирает `sh`.
import { spawnSync } from "node:child_process";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  TERMINAL_PLACEHOLDER,
  buildOrcaLaunch,
  checkLaunchValue,
  type OrcaLaunchInput,
} from "./launch.js";

const INPUT: OrcaLaunchInput = {
  binary: "orca-ide",
  bolt: "core-long-1a2b3c4d",
  root: "/work/topic",
  worktree: "/work/bolt-core-long-1a2b3c4d",
  brief: "/work/topic/memory-bank/bolts/core-long-1a2b3c4d/run/brief.md",
  profile:
    "/work/topic/memory-bank/bolts/core-long-1a2b3c4d/run/permissions.json",
  model: "opus",
  effort: "high",
};

// EN: Words of a shell command line as `sh` splits them (quotes removed, no expansion of the words used here).
// RU: Слова командной строки оболочки, как их разбивает `sh` (кавычки удалены, использованные слова не раскрываются).
function shellWords(line: string): string[] {
  const result = spawnSync("sh", ["-c", `printf '%s\\0' ${line}`], {
    encoding: "utf8",
    env: { PATH: "/usr/bin:/bin" },
  });
  expect(result.status, result.stderr).toBe(0);
  return result.stdout.split("\0").slice(0, -1);
}

function commandOf(prepare: readonly string[]): string {
  const at = prepare.indexOf("--command");
  expect(at).toBeGreaterThan(0);
  return prepare[at + 1] ?? "";
}

function exitCodeOf(run: () => unknown): number | undefined {
  try {
    run();
  } catch (error) {
    return (error as { exitCode?: number }).exitCode;
  }
  return undefined;
}

describe("buildOrcaLaunch", () => {
  it("runner-plan#PC-10 prepare creates the terminal with the worker command and argv takes it over with the brief", () => {
    const launch = buildOrcaLaunch(INPUT);
    expect(launch.prepare).toEqual([
      "orca-ide",
      "terminal",
      "create",
      "--worktree",
      "path:/work/bolt-core-long-1a2b3c4d",
      "--title",
      "core-long-1a2b3c4d",
      "--command",
      "env AIDLC_ROLE=worker AIDLC_BACKEND=orca AIDLC_BOLT=core-long-1a2b3c4d AIDLC_COORDINATOR_ROOT='/work/topic' claude --model opus --effort high --permission-mode dontAsk --settings '/work/topic/memory-bank/bolts/core-long-1a2b3c4d/run/permissions.json'",
      "--json",
    ]);
    expect(launch.argv).toEqual([
      "orca-ide",
      "orchestration",
      "worker-start",
      "--terminal",
      "{terminal}",
      "--worktree",
      "path:/work/bolt-core-long-1a2b3c4d",
      "--spec",
      "/work/topic/memory-bank/bolts/core-long-1a2b3c4d/run/brief.md",
    ]);
    expect(TERMINAL_PLACEHOLDER).toBe("{terminal}");
  });

  it("runner-plan#PC-10 omits --effort when the effort is null", () => {
    const launch = buildOrcaLaunch({ ...INPUT, effort: null });
    expect(shellWords(commandOf(launch.prepare))).toEqual([
      "env",
      "AIDLC_ROLE=worker",
      "AIDLC_BACKEND=orca",
      "AIDLC_BOLT=core-long-1a2b3c4d",
      "AIDLC_COORDINATOR_ROOT=/work/topic",
      "claude",
      "--model",
      "opus",
      "--permission-mode",
      "dontAsk",
      "--settings",
      INPUT.profile,
    ]);
  });

  it("worker-permission-profile#AC-3 the Orca launch carries the profile and AIDLC_ROLE=worker in the worker command", () => {
    const launch = buildOrcaLaunch(INPUT);
    const words = shellWords(commandOf(launch.prepare));
    expect(words[0]).toBe("env");
    expect(words).toContain("AIDLC_ROLE=worker");
    expect(words[words.indexOf("AIDLC_ROLE=worker") + 1]).toBe(
      "AIDLC_BACKEND=orca",
    );
    const settings = words.indexOf("--settings");
    expect(words[settings + 1]).toBe(INPUT.profile);
    const mode = words.indexOf("--permission-mode");
    expect(words[mode + 1]).toBe("dontAsk");
    expect(launch.argv).not.toContain("--model");
    expect(launch.argv).not.toContain("--effort");
  });

  it("bolt-runner-contract#EC-2 a brief and paths with spaces are single elements and quoted words of the command", () => {
    const input: OrcaLaunchInput = {
      ...INPUT,
      root: "/work/my topic",
      worktree: "/work/bolt dir/core-long-1a2b3c4d",
      brief: "/work/my topic/memory-bank/bolts/core-long-1a2b3c4d/run/brief.md",
      profile:
        "/work/my topic/memory-bank/bolts/core-long-1a2b3c4d/run/it's permissions.json",
    };
    const launch = buildOrcaLaunch(input);
    expect(launch.argv.at(-2)).toBe("--spec");
    expect(launch.argv.at(-1)).toBe(input.brief);
    expect(launch.argv).toContain("path:/work/bolt dir/core-long-1a2b3c4d");
    expect(launch.argv).toHaveLength(9);
    const words = shellWords(commandOf(launch.prepare));
    expect(words).toContain("AIDLC_COORDINATOR_ROOT=/work/my topic");
    expect(words.at(-1)).toBe(input.profile);
  });

  it("stage-delegation-reconcile#AC-3 no launch array names --worktree current; both name the bolt worktree as path:<absolute>", () => {
    const launch = buildOrcaLaunch(INPUT);
    for (const argv of [launch.prepare, launch.argv]) {
      const at = argv.indexOf("--worktree");
      expect(argv[at + 1]).toBe(`path:${INPUT.worktree}`);
      expect(argv).not.toContain("current");
    }
  });

  it("bolt-runner-contract#EC-3 a model id starting with a dash or holding shell metacharacters exits 5", () => {
    for (const model of [
      "-x",
      "--dangerously-skip-permissions",
      "opus;rm",
      "a b",
      "$(id)",
      "op`us`",
    ]) {
      expect(
        exitCodeOf(() => buildOrcaLaunch({ ...INPUT, model })),
        model,
      ).toBe(5);
      expect(
        exitCodeOf(() => {
          checkLaunchValue("model", model);
        }),
        model,
      ).toBe(5);
    }
    expect(exitCodeOf(() => buildOrcaLaunch({ ...INPUT, effort: "-h" }))).toBe(
      5,
    );
    expect(
      exitCodeOf(() => {
        checkLaunchValue("model", "claude-opus-5");
      }),
    ).toBe(undefined);
  });

  it("bolt-runner-contract#EC-2 property: any brief path is exactly one element of argv", () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 40 }).map((tail) => `/b/${tail}`),
        (brief) => {
          const launch = buildOrcaLaunch({ ...INPUT, brief });
          expect(launch.argv.at(-1)).toBe(brief);
          expect(launch.argv.filter((word) => word === brief)).toHaveLength(1);
          expect(launch.argv).toHaveLength(9);
        },
      ),
      { includeErrorInReport: true },
    );
  });

  it("bolt-runner-contract#EC-3 property: any model id with a leading dash or a shell metacharacter exits 5", () => {
    const bad = fc.oneof(
      fc.string({ maxLength: 10 }).map((tail) => `-${tail}`),
      fc
        .tuple(
          fc.stringMatching(/^[a-z]{0,5}$/),
          fc.constantFrom(
            ";",
            "|",
            "&",
            "$",
            "`",
            " ",
            "'",
            '"',
            "(",
            ")",
            "<",
            ">",
            "\n",
            "*",
          ),
          fc.stringMatching(/^[a-z]{0,5}$/),
        )
        .map(([a, meta, b]) => `${a}${meta}${b}`),
    );
    fc.assert(
      fc.property(bad, (model) => {
        expect(exitCodeOf(() => buildOrcaLaunch({ ...INPUT, model }))).toBe(5);
      }),
      { includeErrorInReport: true },
    );
  });
});
