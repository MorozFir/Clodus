// EN: Tests of the Orca binary resolver and the Orca probe (story orca-binary-resolution, backend-selection EC-3,
// EN: runner-plan PC-11). The probe runs against a fake process runner or fake executables on a test PATH.
// RU: Тесты разрешения программы Orca и проверки Orca (история orca-binary-resolution, backend-selection EC-3,
// RU: runner-plan PC-11). Проверка работает с поддельным запуском процессов или поддельными программами в тестовом PATH.
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { ExecError, ExecTimeoutError } from "../shared/errors.js";
import type { ExecOptions, ExecResult } from "../shared/exec.js";
import { makeExecutable, makeTempDir } from "../shared/test-helpers.js";
import {
  PROBE_TIMEOUT_MS,
  probeOrca,
  resolveOrcaBinary,
} from "./orca-binary.js";
import {
  B,
  cleanupTempDirs,
  field,
  makeRunFixture,
  resultOf,
  runRun,
} from "./test-helpers.js";
import type { Env, RunExec } from "./types.js";

afterEach(cleanupTempDirs);

type Answer = "ok" | "missing" | "exit-7" | "timeout";

interface Recorder {
  readonly exec: RunExec;
  readonly calls: string[][];
  readonly options: ExecOptions[];
}

function ok(argv: readonly string[], value: unknown): ExecResult {
  const stdout = `${JSON.stringify({ id: "x", ok: true, result: value })}\n`;
  return {
    argv,
    status: 0,
    signal: null,
    stdout,
    stderr: "",
    stdoutBytes: Buffer.from(stdout),
    durationMs: 1,
  };
}

// EN: Fake runner: `status` answers by `answer`; `orchestration check` names a dispatch when `dispatch` is set.
// RU: Поддельный запуск: `status` отвечает по `answer`; `orchestration check` называет рассылку, если задан `dispatch`.
function recorder(answer: Answer, dispatch = false): Recorder {
  const calls: string[][] = [];
  const options: ExecOptions[] = [];
  const exec: RunExec = (argv, given) => {
    const execOptions = given ?? {};
    calls.push([...argv]);
    options.push(execOptions);
    if (argv[1] === "status") {
      if (answer === "missing") {
        return Promise.reject(
          new ExecError(argv, `cannot start ${argv[0] ?? ""}: ENOENT`, {
            spawnErrorCode: "ENOENT",
          }),
        );
      }
      if (answer === "timeout") {
        return Promise.reject(
          new ExecTimeoutError(argv, execOptions.timeoutMs ?? PROBE_TIMEOUT_MS),
        );
      }
      if (answer === "exit-7") {
        return Promise.resolve({
          ...ok(argv, {}),
          status: 7,
          stdout: "",
          stderr: "runtime failed\n",
        });
      }
      return Promise.resolve(ok(argv, { runtime: { reachable: true } }));
    }
    if (argv[1] === "orchestration" && argv[2] === "check") {
      return Promise.resolve(
        ok(
          argv,
          dispatch
            ? { dispatchId: "ctx_0123456789ab", messages: [] }
            : { messages: [] },
        ),
      );
    }
    if (argv[1] === "worktree") {
      return Promise.resolve(ok(argv, { worktree: { path: "/w" } }));
    }
    return Promise.resolve(ok(argv, {}));
  };
  return { exec, calls, options };
}

describe("resolveOrcaBinary", () => {
  it("orca-binary-resolution#AC-1 returns ORCA_CLI_COMMAND whatever the other variables and the platform are", () => {
    const value = "/opt/orca/bin/orca-wsl";
    const envs: Env[] = [
      { ORCA_CLI_COMMAND: value },
      { ORCA_CLI_COMMAND: value, ORCA_DEV_REPO_ROOT: "/src/orca" },
      { ORCA_CLI_COMMAND: value, ORCA_TERMINAL_HANDLE: "term_1" },
      {
        ORCA_CLI_COMMAND: value,
        ORCA_DEV_REPO_ROOT: "/src/orca",
        ORCA_TERMINAL_HANDLE: "term_1",
      },
    ];
    for (const env of envs) {
      for (const platform of ["linux", "darwin", "win32"] as const) {
        expect(resolveOrcaBinary(env, platform), platform).toBe(value);
      }
    }
  });

  it("orca-binary-resolution#AC-2 returns orca-dev when ORCA_CLI_COMMAND is unset and ORCA_DEV_REPO_ROOT is set", () => {
    expect(
      resolveOrcaBinary({ ORCA_DEV_REPO_ROOT: "/src/orca" }, "linux"),
    ).toBe("orca-dev");
    expect(
      resolveOrcaBinary(
        { ORCA_DEV_REPO_ROOT: "/src/orca", ORCA_TERMINAL_HANDLE: "term_1" },
        "linux",
      ),
    ).toBe("orca-dev");
    expect(
      resolveOrcaBinary({ ORCA_DEV_REPO_ROOT: "/src/orca" }, "darwin"),
    ).toBe("orca-dev");
  });

  it("orca-binary-resolution#AC-3 returns orca-ide on Linux without the terminal marker, orca with it, orca elsewhere", () => {
    expect(resolveOrcaBinary({}, "linux")).toBe("orca-ide");
    expect(resolveOrcaBinary({ PATH: "/usr/bin:/bin" }, "linux")).toBe(
      "orca-ide",
    );
    expect(
      resolveOrcaBinary({ ORCA_TERMINAL_HANDLE: "term_82f1b8b6" }, "linux"),
    ).toBe("orca");
    expect(resolveOrcaBinary({}, "darwin")).toBe("orca");
    expect(resolveOrcaBinary({}, "win32")).toBe("orca");
  });

  it("orca-binary-resolution#EC-1 treats an empty ORCA_CLI_COMMAND as unset", () => {
    expect(resolveOrcaBinary({ ORCA_CLI_COMMAND: "" }, "linux")).toBe(
      "orca-ide",
    );
    expect(
      resolveOrcaBinary(
        { ORCA_CLI_COMMAND: "", ORCA_DEV_REPO_ROOT: "/src/orca" },
        "linux",
      ),
    ).toBe("orca-dev");
    expect(
      resolveOrcaBinary(
        { ORCA_CLI_COMMAND: "", ORCA_TERMINAL_HANDLE: "term_1" },
        "linux",
      ),
    ).toBe("orca");
  });

  it("orca-binary-resolution#EC-2 trims surrounding whitespace of ORCA_CLI_COMMAND", () => {
    expect(
      resolveOrcaBinary({ ORCA_CLI_COMMAND: "  /opt/orca/orca \n" }, "linux"),
    ).toBe("/opt/orca/orca");
    expect(resolveOrcaBinary({ ORCA_CLI_COMMAND: " \t " }, "linux")).toBe(
      "orca-ide",
    );
  });

  it("orca-binary-resolution#EC-4 uses orca inside an Orca terminal on Linux", () => {
    expect(
      resolveOrcaBinary(
        {
          ORCA_TERMINAL_HANDLE: "term_82f1b8b6-25d7-4235-ae04-0ebe4f3a1e50",
          ORCA_PANE_KEY: "pane",
          ORCA_CLI_BIN_DIR: "/home/u/.config/orca/linux-orca-cli-shim",
        },
        "linux",
      ),
    ).toBe("orca");
  });

  it("orca-binary-resolution#EC-5 uses the ORCA_CLI_COMMAND exported for a WSL session as one executable", () => {
    const exported = "/mnt/c/Program Files/Orca/resources/bin/orca.exe";
    expect(
      resolveOrcaBinary(
        { ORCA_CLI_COMMAND: exported, ORCA_TERMINAL_HANDLE: "term_1" },
        "linux",
      ),
    ).toBe(exported);
  });

  it("orca-binary-resolution#AC-1..AC-3 property: the resolver follows the rule and never returns bare orca on Linux without the marker", () => {
    const value = fc.option(
      fc.oneof(
        fc.constant(""),
        fc.constant("  "),
        fc.stringMatching(/^ ?\/[a-z]{1,8}\/[a-z-]{1,8} ?$/),
      ),
      { nil: undefined },
    );
    fc.assert(
      fc.property(
        value,
        value,
        value,
        fc.constantFrom<"linux" | "darwin" | "win32">(
          "linux",
          "darwin",
          "win32",
        ),
        (command, dev, handle, platform) => {
          const env: Env = {
            ORCA_CLI_COMMAND: command,
            ORCA_DEV_REPO_ROOT: dev,
            ORCA_TERMINAL_HANDLE: handle,
          };
          const nonEmpty = (text: string | undefined): boolean =>
            text !== undefined && text.trim() !== "";
          const expected = nonEmpty(command)
            ? (command ?? "").trim()
            : nonEmpty(dev)
              ? "orca-dev"
              : platform === "linux"
                ? nonEmpty(handle)
                  ? "orca"
                  : "orca-ide"
                : "orca";
          const actual = resolveOrcaBinary(env, platform);
          expect(actual).toBe(expected);
          if (platform === "linux" && !nonEmpty(handle)) {
            expect(actual).not.toBe("orca");
          }
        },
      ),
      { includeErrorInReport: true },
    );
  });
});

describe("probeOrca", () => {
  it("orca-binary-resolution#AC-5 a missing binary is unreachable with the binary in the note and no other binary is tried", async () => {
    const fake = recorder("missing");
    const probe = await probeOrca({
      env: { PATH: "/nowhere" },
      platform: "linux",
      exec: fake.exec,
    });
    expect(probe.reachable).toBe(false);
    expect(probe.binary).toBe("orca-ide");
    expect(probe.notes).toContain("orca unreachable: orca-ide not found");
    expect(fake.calls.length).toBeGreaterThan(0);
    for (const call of fake.calls) {
      expect(call[0]).toBe("orca-ide");
    }
  });

  it("orca-binary-resolution#EC-3 a binary that exits non-zero is unreachable with the exit status and nothing else is tried", async () => {
    const fake = recorder("exit-7");
    const probe = await probeOrca({
      env: { ORCA_DEV_REPO_ROOT: "/src/orca" },
      platform: "linux",
      exec: fake.exec,
    });
    expect(probe.reachable).toBe(false);
    expect(
      probe.notes.some((note) => note.startsWith("orca unreachable")),
    ).toBe(true);
    expect(probe.notes.join("\n")).toMatch(/\b7\b/);
    expect(fake.calls.length).toBeGreaterThan(0);
    for (const call of fake.calls) {
      expect(call[0]).toBe("orca-dev");
    }
  });

  it("orca-binary-resolution#EC-5 probes exactly the ORCA_CLI_COMMAND value", async () => {
    const exported = "/mnt/c/Program Files/Orca/orca.exe";
    const fake = recorder("ok");
    const probe = await probeOrca({
      env: { ORCA_CLI_COMMAND: exported },
      platform: "linux",
      exec: fake.exec,
    });
    expect(probe.reachable).toBe(true);
    expect(probe.binary).toBe(exported);
    expect(fake.calls[0]?.slice(0, 2)).toEqual([exported, "status"]);
    for (const call of fake.calls) {
      expect(call[0]).toBe(exported);
    }
  });

  it("orca-binary-resolution#EC-4 probes orca inside an Orca terminal and is reachable without a live dispatch", async () => {
    const fake = recorder("ok", false);
    const probe = await probeOrca({
      env: { ORCA_TERMINAL_HANDLE: "term_1" },
      platform: "linux",
      exec: fake.exec,
    });
    expect(probe.binary).toBe("orca");
    expect(probe.reachable).toBe(true);
    expect(probe.callerIsWorker).toBe(false);
    expect(fake.calls.every((call) => call[0] === "orca")).toBe(true);
  });

  it("backend-selection#EC-3 a probe that times out after 5 s is failed with the reason in the notes", async () => {
    const fake = recorder("timeout");
    const probe = await probeOrca({
      env: {},
      platform: "linux",
      exec: fake.exec,
    });
    expect(probe.reachable).toBe(false);
    expect(probe.notes.join("\n")).toContain("timed out after 5000 ms");
    const status = fake.calls.findIndex((call) => call[1] === "status");
    expect(status).toBeGreaterThanOrEqual(0);
    expect(fake.options[status]?.timeoutMs).toBe(5000);
  });

  it("runner-plan#PC-11 a caller with a worker AIDLC_ROLE makes orca unavailable with the worker note", async () => {
    const fake = recorder("ok");
    const probe = await probeOrca({
      env: { AIDLC_ROLE: "worker" },
      platform: "linux",
      exec: fake.exec,
    });
    expect(probe.callerIsWorker).toBe(true);
    expect(probe.reachable).toBe(false);
    expect(probe.notes).toContain("orca unavailable: caller is an Orca worker");
  });

  it("runner-plan#PC-11 a live dispatch of the terminal makes orca unavailable and the peek belongs to the probe", async () => {
    const fake = recorder("ok", true);
    const probe = await probeOrca({
      env: { ORCA_TERMINAL_HANDLE: "term_abc" },
      platform: "linux",
      exec: fake.exec,
    });
    expect(probe.callerIsWorker).toBe(true);
    expect(probe.reachable).toBe(false);
    expect(probe.notes).toContain("orca unavailable: caller is an Orca worker");
    expect(fake.calls).toContainEqual([
      "orca",
      "orchestration",
      "check",
      "--terminal",
      "term_abc",
      "--peek",
      "--json",
    ]);
  });

  it("runner-plan#PC-11 the coordinator role and a terminal without a dispatch keep orca available", async () => {
    const fake = recorder("ok", false);
    const probe = await probeOrca({
      env: { AIDLC_ROLE: "coordinator", ORCA_TERMINAL_HANDLE: "term_abc" },
      platform: "linux",
      exec: fake.exec,
    });
    expect(probe.callerIsWorker).toBe(false);
    expect(probe.reachable).toBe(true);
    expect(probe.notes).toEqual([]);
  });
});

describe("Orca binary on a test PATH", () => {
  it("orca-binary-resolution#AC-4 neither the probe nor a dry-run start runs a bare orca outside an Orca terminal", async () => {
    const dir = makeTempDir("aidlc-orca-path-");
    const marker = join(dir, "bare-orca-was-run");
    writeFileSync(join(dir, "orca"), `#!/bin/sh\ntouch '${marker}'\nexit 0\n`);
    writeFileSync(
      join(dir, "orca-ide"),
      [
        "#!/bin/sh",
        'case "$1" in',
        `  status) printf '%s\\n' '{"id":"x","ok":true,"result":{"runtime":{"reachable":true}}}' ;;`,
        `  worktree) printf '%s\\n' '{"id":"x","ok":true,"result":{"worktree":{"path":"/tmp"}}}' ;;`,
        `  *) printf '%s\\n' '{"id":"x","ok":true,"result":{}}' ;;`,
        "esac",
        "",
      ].join("\n"),
    );
    makeExecutable(join(dir, "orca"));
    makeExecutable(join(dir, "orca-ide"));
    const env: Env = {
      PATH: `${dir}:/usr/local/bin:/usr/bin:/bin`,
      HOME: process.env["HOME"],
    };
    const probe = await probeOrca({ env, platform: "linux" });
    expect(probe.binary).toBe("orca-ide");
    expect(probe.reachable).toBe(true);
    expect(existsSync(marker)).toBe(false);
    const fixture = makeRunFixture();
    const run = await runRun(
      fixture,
      ["start", B.long, "--backend", "orca", "--dry-run", "--json"],
      { env },
    );
    expect(run.code, run.stderr).toBe(0);
    const argv = field(resultOf(run), "launch")["argv"] as string[] | undefined;
    expect(argv?.[0]).toBe("orca-ide");
    expect(existsSync(marker)).toBe(false);
  });
});
