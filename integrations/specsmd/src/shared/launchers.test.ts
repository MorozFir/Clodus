import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  PACKAGE_ROOT,
  cleanupTempDirs,
  gitSync,
  makeExecutable,
  makeTempDir,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const NAMES = ["aidlc-sync", "aidlc-gate", "aidlc-hook"] as const;

// EN: Every launcher of the package.
// RU: Все запускающие скрипты пакета.
const ALL_LAUNCHERS = [
  "aidlc-gate",
  "aidlc-git",
  "aidlc-hook",
  "aidlc-metrics",
  "aidlc-models",
  "aidlc-run",
  "aidlc-sync",
] as const;

// EN: Mode check of a launcher file: some executable bit is set. The group and other write bits depend on the umask
// EN: of the checkout (`0o755` under `umask 022`, `0o775` under `umask 002`) and are not checked.
// RU: Проверка режима файла запускающего скрипта: установлен какой-либо бит исполнения. Биты записи группы и прочих
// RU: зависят от umask при checkout (`0o755` при `umask 022`, `0o775` при `umask 002`) и не проверяются.
const hasExecutableBit = (file: string): boolean =>
  (statSync(file).mode & 0o111) !== 0;

// EN: Runs `act` with the process umask set to `mask` and restores the previous umask.
// RU: Выполняет `act` с umask процесса, равным `mask`, и восстанавливает прежний umask.
function withUmask<T>(mask: number, act: () => T): T {
  const previous = process.umask(mask);
  try {
    return act();
  } finally {
    process.umask(previous);
  }
}

// EN: Copy of a launcher written as a checkout writes it: the requested mode masked by the process umask.
// RU: Копия запускающего скрипта, записанная так, как ее пишет checkout: запрошенный режим с маской umask процесса.
function checkoutCopy(dir: string, name: string, mode: number): string {
  const target = join(dir, name);
  writeFileSync(target, readFileSync(join(PACKAGE_ROOT, "bin", name)), {
    mode,
  });
  return target;
}

// EN: Creates a repository that contains copies of the launchers and, optionally, stub dist files.
// RU: Создает репозиторий с копиями launcher-скриптов и, при необходимости, заглушками dist.
function makeProject(options: { dist?: boolean } = {}): string {
  const root = makeTempDir("aidlc-launch-");
  gitSync(root, "init", "-q", "-b", "main");
  const bin = join(root, "integrations", "specsmd", "bin");
  mkdirSync(bin, { recursive: true });
  for (const name of NAMES) {
    copyFileSync(join(PACKAGE_ROOT, "bin", name), join(bin, name));
    makeExecutable(join(bin, name));
  }
  if (options.dist === true) {
    const dist = join(root, "integrations", "specsmd", "dist", "bin");
    mkdirSync(dist, { recursive: true });
    for (const name of NAMES) {
      writeFileSync(
        join(dist, `${name}.js`),
        `process.stdout.write(JSON.stringify({ name: ${JSON.stringify(name)}, args: process.argv.slice(2), cwd: process.cwd() }));\n` +
          "process.exit(Number(process.env.STUB_EXIT ?? 0));\n",
      );
    }
  }
  return root;
}

function launch(
  root: string,
  name: string,
  args: string[],
  options: { cwd?: string; input?: string; env?: NodeJS.ProcessEnv } = {},
) {
  const result = spawnSync(
    join(root, "integrations", "specsmd", "bin", name),
    args,
    {
      cwd: options.cwd ?? root,
      encoding: "utf8",
      input: options.input ?? "",
      env: { ...process.env, ...options.env },
    },
  );
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

function writeState(root: string, bolt: string, phase: string): void {
  const dir = join(root, "memory-bank", "bolts", bolt, "verification");
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "state.json"),
    JSON.stringify({ bolt, phase }, null, 2),
  );
}

const WRITE_INPUT = JSON.stringify({
  hook_event_name: "PreToolUse",
  tool_name: "Write",
  tool_input: { file_path: "x" },
});
const BASH_INPUT = JSON.stringify({
  hook_event_name: "PreToolUse",
  tool_name: "Bash",
  tool_input: { command: "npm ci" },
});

describe("launcher files", () => {
  it.each(NAMES)("%s is an executable POSIX sh script", (name) => {
    const file = join(PACKAGE_ROOT, "bin", name);
    expect(hasExecutableBit(file)).toBe(true);
    expect(readFileSync(file, "utf8").startsWith("#!/bin/sh\n")).toBe(true);
  });
});

describe("launcher mode check", () => {
  it("launcher-tests-umask#AC-1 launcher is executable under umask 002", () => {
    // EN: Arrange: copies of every launcher checked out executable under `umask 002`.
    // RU: Подготовка: копии всех запускающих скриптов, извлеченные исполняемыми при `umask 002`.
    const dir = makeTempDir("aidlc-umask-");
    const copies = withUmask(0o002, () =>
      ALL_LAUNCHERS.map((name) => checkoutCopy(dir, name, 0o777)),
    );

    for (const file of copies) {
      // EN: Act: the mode check and a run of the copy outside any repository.
      // RU: Действие: проверка режима и запуск копии вне репозитория.
      const run = spawnSync(file, ["--help"], { cwd: dir, encoding: "utf8" });

      // EN: Assert: the umask left group write on, the check accepts the file and the system runs it.
      // RU: Проверка: umask оставил запись группы, проверка принимает файл, и система его запускает.
      expect(statSync(file).mode & 0o777, file).toBe(0o775);
      expect(hasExecutableBit(file), file).toBe(true);
      expect(run.error, file).toBeUndefined();
      expect(run.status, file).not.toBeNull();
    }
    for (const name of ALL_LAUNCHERS) {
      expect(hasExecutableBit(join(PACKAGE_ROOT, "bin", name)), name).toBe(
        true,
      );
    }
  });

  it("launcher-tests-umask#AC-2 launcher without the executable bit fails the check", () => {
    // EN: Arrange: copies without any executable bit, under the default and the group-writable umask.
    // RU: Подготовка: копии без битов исполнения при обычном umask и umask с записью группы.
    const dir = makeTempDir("aidlc-umask-");
    const plain = withUmask(0o022, () =>
      checkoutCopy(dir, "aidlc-gate", 0o644),
    );
    const shared = withUmask(0o002, () =>
      checkoutCopy(dir, "aidlc-sync", 0o664),
    );

    for (const file of [plain, shared]) {
      // EN: Act.
      // RU: Действие.
      const run = spawnSync(file, ["--help"], { cwd: dir, encoding: "utf8" });

      // EN: Assert: the check refuses the file, as the system refuses to run it.
      // RU: Проверка: проверка отклоняет файл так же, как система отказывается его запускать.
      expect(hasExecutableBit(file), file).toBe(false);
      expect((run.error as NodeJS.ErrnoException | undefined)?.code, file).toBe(
        "EACCES",
      );
    }
    expect(statSync(plain).mode & 0o777).toBe(0o644);
    expect(statSync(shared).mode & 0o777).toBe(0o664);
  });
});

describe("launchers with a built dist", () => {
  it.each(NAMES)(
    "%s execs the matching dist file with arguments unchanged",
    (name) => {
      const root = makeProject({ dist: true });
      const result = launch(root, name, ["a b", "--flag=$HOME", "*", ""]);
      expect(result.status).toBe(0);
      expect(JSON.parse(result.stdout)).toMatchObject({
        name,
        args: ["a b", "--flag=$HOME", "*", ""],
      });
    },
  );

  it("passes the exit code of the command through", () => {
    const root = makeProject({ dist: true });
    expect(
      launch(root, "aidlc-gate", [], { env: { STUB_EXIT: "3" } }).status,
    ).toBe(3);
    expect(
      launch(root, "aidlc-sync", [], { env: { STUB_EXIT: "6" } }).status,
    ).toBe(6);
  });

  it("forwards stdin to the command", () => {
    const root = makeProject({ dist: true });
    writeFileSync(
      join(root, "integrations", "specsmd", "dist", "bin", "aidlc-hook.js"),
      "process.stdin.pipe(process.stdout);\n",
    );
    expect(
      launch(root, "aidlc-hook", ["stop"], { input: '{"x":1}' }).stdout,
    ).toBe('{"x":1}');
  });

  it("resolves the repository root from the working directory", () => {
    const root = makeProject({ dist: true });
    const nested = join(root, "deep", "dir");
    mkdirSync(nested, { recursive: true });
    const result = launch(root, "aidlc-sync", ["verify"], { cwd: nested });
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({ args: ["verify"] });
  });

  it("uses the dist of the work tree that contains the working directory", () => {
    const sessionRoot = makeProject({ dist: true });
    const other = makeProject({ dist: true });
    writeFileSync(
      join(other, "integrations", "specsmd", "dist", "bin", "aidlc-sync.js"),
      'process.stdout.write("other-tree");\n',
    );
    const result = launch(sessionRoot, "aidlc-sync", [], { cwd: other });
    expect(result.stdout).toBe("other-tree");
  });

  it("falls back to the location of the launcher outside a git repository", () => {
    const root = makeProject({ dist: true });
    rmGit(root);
    const outside = makeTempDir("aidlc-outside-");
    const result = launch(root, "aidlc-sync", ["x"], { cwd: outside });
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({ args: ["x"] });
  });

  it("adds little start-up time over bare node", () => {
    const root = makeProject({ dist: true });
    const stub = join(
      root,
      "integrations",
      "specsmd",
      "dist",
      "bin",
      "aidlc-sync.js",
    );
    const median = (values: number[]): number =>
      [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
    const time = (run: () => void): number => {
      const started = process.hrtime.bigint();
      run();
      return Number(process.hrtime.bigint() - started) / 1e6;
    };
    const direct: number[] = [];
    const launched: number[] = [];
    for (let i = 0; i < 9; i += 1) {
      direct.push(
        time(() => spawnSync(process.execPath, [stub], { cwd: root })),
      );
      launched.push(time(() => launch(root, "aidlc-sync", [])));
    }
    expect(median(launched) - median(direct)).toBeLessThan(150);
  });
});

describe("launchers without dist", () => {
  it.each(["aidlc-sync", "aidlc-gate"])(
    "%s prints the install hint and exits 5",
    (name) => {
      const root = makeProject();
      const result = launch(root, name, ["status"]);
      expect(result.status).toBe(5);
      expect(result.stderr).toContain('run "npm ci" at the repository root');
      expect(result.stdout).toBe("");
    },
  );

  it("aidlc-hook allows everything when no verified bolt is active", () => {
    const root = makeProject();
    writeState(root, "done-bolt", "complete");
    writeState(root, "aborted-bolt", "aborted");
    for (const event of [
      "pre-tool-use",
      "subagent-stop",
      "stop",
      "session-start",
    ]) {
      const result = launch(root, "aidlc-hook", [event], {
        input: WRITE_INPUT,
      });
      expect(result.status).toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain('run "npm ci" at the repository root');
    }
  });

  it("aidlc-hook allows when there is no memory-bank at all", () => {
    const root = makeProject();
    const result = launch(root, "aidlc-hook", ["pre-tool-use"], {
      input: WRITE_INPUT,
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe("");
  });

  it("aidlc-hook denies write tools while a verified bolt is active (fail-closed)", () => {
    const root = makeProject();
    writeState(root, "active-bolt", "implementing");
    for (const tool of ["Edit", "Write", "MultiEdit", "NotebookEdit"]) {
      const input = JSON.stringify({
        hook_event_name: "PreToolUse",
        tool_name: tool,
        tool_input: {},
      });
      const result = launch(root, "aidlc-hook", ["pre-tool-use"], { input });
      expect(result.status).toBe(0);
      const output = JSON.parse(result.stdout) as {
        hookSpecificOutput: {
          hookEventName: string;
          permissionDecision: string;
          permissionDecisionReason: string;
        };
      };
      expect(output.hookSpecificOutput.hookEventName).toBe("PreToolUse");
      expect(output.hookSpecificOutput.permissionDecision).toBe("deny");
      expect(output.hookSpecificOutput.permissionDecisionReason).toContain(
        "npm ci",
      );
    }
  });

  it("aidlc-hook still allows other tools so that the install command can run", () => {
    const root = makeProject();
    writeState(root, "active-bolt", "verifying");
    const result = launch(root, "aidlc-hook", ["pre-tool-use"], {
      input: BASH_INPUT,
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe("");
  });

  it("aidlc-hook allows non-tool events while a bolt is active", () => {
    const root = makeProject();
    writeState(root, "active-bolt", "verifying");
    for (const event of ["subagent-stop", "stop", "session-start"]) {
      const result = launch(root, "aidlc-hook", [event], {
        input: WRITE_INPUT,
      });
      expect(result.status).toBe(0);
      expect(result.stdout).toBe("");
    }
  });
});

function rmGit(root: string): void {
  spawnSync("rm", ["-rf", join(root, ".git")]);
}

// EN: Repository with a copy of the aidlc-metrics launcher and, optionally, a stub dist entry.
// RU: Репозиторий с копией launcher-скрипта aidlc-metrics и, при необходимости, заглушкой dist.
function makeMetricsProject(options: { dist?: boolean } = {}): string {
  const root = makeTempDir("aidlc-launch-metrics-");
  gitSync(root, "init", "-q", "-b", "main");
  const bin = join(root, "integrations", "specsmd", "bin");
  mkdirSync(bin, { recursive: true });
  copyFileSync(
    join(PACKAGE_ROOT, "bin", "aidlc-metrics"),
    join(bin, "aidlc-metrics"),
  );
  makeExecutable(join(bin, "aidlc-metrics"));
  if (options.dist === true) {
    const dist = join(root, "integrations", "specsmd", "dist", "bin");
    mkdirSync(dist, { recursive: true });
    writeFileSync(
      join(dist, "aidlc-metrics.js"),
      'process.stdout.write(JSON.stringify({ name: "aidlc-metrics", args: process.argv.slice(2) }));\n' +
        "process.exit(Number(process.env.STUB_EXIT ?? 0));\n",
    );
  }
  return root;
}

describe("aidlc-metrics launcher", () => {
  it("is an executable POSIX sh script named aidlc-metrics with the install hint", () => {
    const file = join(PACKAGE_ROOT, "bin", "aidlc-metrics");
    const script = readFileSync(file, "utf8");

    expect(hasExecutableBit(file)).toBe(true);
    expect(script.startsWith("#!/bin/sh\n")).toBe(true);
    expect(script).toContain('NAME="aidlc-metrics"');
    expect(script).toContain('run "npm ci" at the repository root');
  });

  it("has the bin entry dist/bin/aidlc-metrics.js and an entry file that runs runMetricsCli", () => {
    const manifest = JSON.parse(
      readFileSync(join(PACKAGE_ROOT, "package.json"), "utf8"),
    ) as { bin: Record<string, string> };
    const entry = readFileSync(
      join(PACKAGE_ROOT, "src", "bin", "aidlc-metrics.ts"),
      "utf8",
    );

    expect(manifest.bin["aidlc-metrics"]).toBe("dist/bin/aidlc-metrics.js");
    expect(entry.startsWith("#!/usr/bin/env node")).toBe(true);
    expect(entry).toContain("runMetricsCli");
  });

  it("prints the install hint and exits 5 when dist/bin/aidlc-metrics.js is missing", () => {
    const root = makeMetricsProject();

    const result = launch(root, "aidlc-metrics", ["--help"]);

    expect(result.status).toBe(5);
    expect(result.stderr).toContain('run "npm ci" at the repository root');
    expect(result.stdout).toBe("");
  });

  it("execs dist/bin/aidlc-metrics.js with arguments unchanged and passes its exit code through", () => {
    const root = makeMetricsProject({ dist: true });

    const result = launch(root, "aidlc-metrics", ["intent", "a b", "--json"]);
    const failed = launch(root, "aidlc-metrics", [], {
      env: { STUB_EXIT: "3" },
    });

    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      name: "aidlc-metrics",
      args: ["intent", "a b", "--json"],
    });
    expect(failed.status).toBe(3);
  });
});
