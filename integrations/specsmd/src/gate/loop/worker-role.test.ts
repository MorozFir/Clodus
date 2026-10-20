// EN: Role refusal of the human-decision commands (runner-plan PC-1, PC-2): a process with a worker value of
// EN: `AIDLC_ROLE` is refused with exit 3 before any state is read or written, however the process was started.
// RU: Отказ по роли для команд решения человека (runner-plan PC-1, PC-2): процесс со значением рабочего в `AIDLC_ROLE`
// RU: получает отказ с кодом 3 до чтения или записи состояния, как бы процесс ни был запущен.
import { spawnSync } from "node:child_process";
import {
  existsSync,
  readFileSync,
  readdirSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { runCli } from "../../shared/cli.js";
import {
  PACKAGE_ROOT,
  cleanupTempDirs,
  makeExecutable,
  makeRepo,
  makeTempDir,
} from "../../shared/test-helpers.js";
import { createGateCli } from "./gate-cli.js";
import { BOLT, NODE, Project } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const GATE_JS = join(PACKAGE_ROOT, "dist", "bin", "aidlc-gate.js");
const RUN_JS = join(PACKAGE_ROOT, "dist", "bin", "aidlc-run.js");
const SYSTEM_PATH = "/usr/local/bin:/usr/bin:/bin";
const INTENT = "demo-intent-1a2b3c4d";

// EN: The human-decision commands of the gate with valid options (PC-1).
// RU: Команды решения человека с допустимыми опциями (PC-1).
const DECISIONS: Readonly<Record<string, readonly string[]>> = {
  checkpoint: [
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "plan",
    "--approved-by",
    "hana",
  ],
  "checkpoint --decided-by": [
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "plan",
    "--approved-by",
    "hana",
    "--decided-by",
    "coordinator",
  ],
  resume: ["resume", "--bolt", BOLT, "--approved-by", "hana"],
  "resume --extra-round": [
    "resume",
    "--bolt",
    BOLT,
    "--approved-by",
    "hana",
    "--extra-round",
  ],
  abort: ["abort", "--bolt", BOLT, "--reason", "stop", "--approved-by", "hana"],
  budget: [
    "budget",
    "--bolt",
    BOLT,
    "--add-rounds",
    "1",
    "--reason",
    "more",
    "--approved-by",
    "hana",
  ],
  "finding accept": [
    "finding",
    "accept",
    "--bolt",
    BOLT,
    "--finding",
    "f-0123456789ab",
    "--kind",
    "accepted",
    "--rationale",
    "later",
    "--approved-by",
    "hana",
  ],
  "conflict resolve": [
    "conflict",
    "resolve",
    "--bolt",
    BOLT,
    "--conflict",
    "c-0001",
    "--as",
    "test-wrong",
    "--approved-by",
    "hana",
  ],
  "lock --upstream": [
    "lock",
    "--bolt",
    BOLT,
    "--upstream",
    "main",
    "--approved-by",
    "hana",
  ],
};

const ABORT_LINE = `aidlc-gate abort --bolt ${BOLT} --reason stop --approved-by hana`;

function filesBelow(dir: string): string[] {
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesBelow(path) : [path];
  });
}

// EN: Bytes of every state file of the bolt and of the intent.
// RU: Байты каждого файла состояния болта и намерения.
function snapshot(root: string): Record<string, string> {
  const files = [
    ...filesBelow(join(root, "memory-bank", "bolts")),
    ...filesBelow(join(root, "memory-bank", "intents")),
  ];
  return Object.fromEntries(
    files.sort().map((path) => [path, readFileSync(path, "base64")]),
  );
}

async function initProject(): Promise<Project> {
  const project = new Project();
  await project.must("init", "--bolt", BOLT);
  return project;
}

function workerEnv(role = "worker"): NodeJS.ProcessEnv {
  return {
    PATH: SYSTEM_PATH,
    HOME: makeTempDir("aidlc-home-"),
    AIDLC_ROLE: role,
    AIDLC_GATE_LOCK_TIMEOUT_MS: "400",
  };
}

function runGate(
  root: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv,
): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(NODE, [GATE_JS, ...args], {
    cwd: root,
    env,
    encoding: "utf8",
  });
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

async function expectRefused(name: string): Promise<void> {
  const project = await initProject();
  const before = snapshot(project.root);
  const args = DECISIONS[name] ?? [];

  const run = runGate(project.root, args, workerEnv());

  expect(run.status, `${run.stderr}${run.stdout}`).toBe(3);
  const head = name.split(" ")[0] ?? name;
  expect(run.stderr).toContain(head);
  expect(run.stderr).toMatch(/worker/i);
  expect(snapshot(project.root)).toEqual(before);
}

// EN: A bin directory with an `aidlc-gate` launcher that records its exit code, and an `ssh`-like wrapper that
// EN: re-parses its words in a shell as `ssh <host> <command>` does.
// RU: Каталог bin с запускающим файлом `aidlc-gate`, записывающим код завершения, и обертка в духе `ssh`, которая
// RU: заново разбирает свои слова в оболочке, как `ssh <host> <command>`.
interface ShellBench {
  readonly bin: string;
  readonly codes: string;
  readonly env: NodeJS.ProcessEnv;
}

function shellBench(withRole: boolean): ShellBench {
  const bin = realpathSync(makeTempDir("aidlc-bin-"));
  const codes = join(realpathSync(makeTempDir("aidlc-codes-")), "codes");
  writeFileSync(
    join(bin, "aidlc-gate"),
    `#!/bin/sh\n"${NODE}" "${GATE_JS}" "$@"\ncode=$?\necho "$code" >> "${codes}"\nexit "$code"\n`,
  );
  makeExecutable(join(bin, "aidlc-gate"));
  writeFileSync(join(bin, "ssh"), '#!/bin/sh\nshift\nexec sh -c "$*"\n');
  makeExecutable(join(bin, "ssh"));
  const env: NodeJS.ProcessEnv = {
    PATH: `${bin}:${SYSTEM_PATH}`,
    HOME: makeTempDir("aidlc-home-"),
    AIDLC_GATE_LOCK_TIMEOUT_MS: "400",
  };
  if (withRole) {
    env["AIDLC_ROLE"] = "worker";
  }
  return { bin, codes, env };
}

async function expectShellFormRefused(
  shell: string,
  script: (bench: ShellBench) => string,
  withRole = true,
): Promise<void> {
  const project = await initProject();
  const bench = shellBench(withRole);
  const before = snapshot(project.root);

  const result = spawnSync(shell, ["-c", script(bench)], {
    cwd: project.root,
    env: bench.env,
    encoding: "utf8",
  });

  const codes = existsSync(bench.codes)
    ? readFileSync(bench.codes, "utf8").trim()
    : `no run (${result.stderr})`;
  expect(codes, result.stderr).toBe("3");
  expect(snapshot(project.root)).toEqual(before);
}

describe("runner-plan PC-1: aidlc-gate refuses human-decision commands of a worker", () => {
  it("PC-1 refuses checkpoint under AIDLC_ROLE=worker with exit 3 and unchanged state", async () => {
    await expectRefused("checkpoint");
  });

  it("PC-1 refuses checkpoint with --decided-by coordinator under AIDLC_ROLE=worker", async () => {
    await expectRefused("checkpoint --decided-by");
  });

  it("PC-1 refuses resume under AIDLC_ROLE=worker", async () => {
    await expectRefused("resume");
  });

  it("PC-1 refuses resume --extra-round under AIDLC_ROLE=worker", async () => {
    await expectRefused("resume --extra-round");
  });

  it("PC-1 refuses abort under AIDLC_ROLE=worker", async () => {
    await expectRefused("abort");
  });

  it("PC-1 refuses budget under AIDLC_ROLE=worker", async () => {
    await expectRefused("budget");
  });

  it("PC-1 refuses finding accept under AIDLC_ROLE=worker", async () => {
    await expectRefused("finding accept");
  });

  it("PC-1 refuses conflict resolve under AIDLC_ROLE=worker", async () => {
    await expectRefused("conflict resolve");
  });

  it("PC-1 refuses lock --upstream under AIDLC_ROLE=worker", async () => {
    await expectRefused("lock --upstream");
  });

  it("PC-1 keeps status working for a worker while refusing abort", async () => {
    const project = await initProject();

    const status = runGate(
      project.root,
      ["status", "--bolt", BOLT],
      workerEnv(),
    );
    const abort = runGate(project.root, DECISIONS["abort"] ?? [], workerEnv());

    expect(status.status, status.stderr).toBe(0);
    expect(abort.status, abort.stderr).toBe(3);
  });

  it("PC-1 refuses abort for every role value other than coordinator, including case variants", async () => {
    const project = await initProject();
    const before = snapshot(project.root);

    for (const role of ["verifier", "Coordinator", "coordinator ", "1"]) {
      const run = runGate(
        project.root,
        DECISIONS["abort"] ?? [],
        workerEnv(role),
      );
      expect(run.status, `${JSON.stringify(role)}: ${run.stderr}`).toBe(3);
    }
    expect(snapshot(project.root)).toEqual(before);
  });

  it("PC-1 property: any non-empty worker role value is refused for every human-decision command with byte-identical state", async () => {
    const project = await initProject();
    const before = snapshot(project.root);
    const names = Object.keys(DECISIONS);

    const out = await fc.check(
      fc.asyncProperty(
        fc.constantFrom(...names),
        fc
          .string({ minLength: 1, maxLength: 12 })
          .filter((value) => value !== "coordinator" && !value.includes("\0")),
        async (name, role) => {
          let stderr = "";
          const code = await runCli(
            createGateCli(),
            [...(DECISIONS[name] ?? [])],
            {
              stdout: () => undefined,
              stderr: (text) => {
                stderr += text;
              },
              env: { AIDLC_ROLE: role, AIDLC_GATE_LOCK_TIMEOUT_MS: "400" },
              cwd: project.root,
            },
          );
          expect(code, `${name} / ${JSON.stringify(role)}: ${stderr}`).toBe(3);
          expect(snapshot(project.root)).toEqual(before);
        },
      ),
      { numRuns: 30 },
    );

    expect(out.failed, fc.defaultReportMessage(out) ?? "").toBe(false);
  });
});

describe("runner-plan PC-1: refusal independent of the start form", () => {
  it("PC-1 refuses a gate command piped into sh", async () => {
    await expectShellFormRefused("sh", () => `echo '${ABORT_LINE}' | sh`);
  });

  it("PC-1 refuses a gate command started by xargs", async () => {
    await expectShellFormRefused(
      "sh",
      () =>
        `echo ${BOLT} | xargs -I{} aidlc-gate abort --bolt {} --reason stop --approved-by hana`,
    );
  });

  it("PC-1 refuses a gate command started by a bash coproc", async () => {
    await expectShellFormRefused(
      "bash",
      () => `coproc ${ABORT_LINE}\nwait $COPROC_PID 2>/dev/null; sleep 0`,
    );
  });

  it("PC-1 refuses a gate command started by a bash EXIT trap", async () => {
    await expectShellFormRefused(
      "bash",
      () => `trap '${ABORT_LINE}' EXIT; true`,
    );
  });

  it("PC-1 refuses a gate command started through a zsh glob path", async () => {
    await expectShellFormRefused(
      "zsh",
      (bench) =>
        `${bench.bin}/aidlc-g[a]te abort --bolt ${BOLT} --reason stop --approved-by hana`,
    );
  });

  it("PC-1 refuses a gate command in a bash -c launcher string", async () => {
    await expectShellFormRefused("sh", () => `bash -c '${ABORT_LINE}'`);
  });

  it("PC-1 refuses a gate command through an ssh-like wrapper that re-parses the words", async () => {
    await expectShellFormRefused("sh", () => `ssh localhost ${ABORT_LINE}`);
  });

  it("PC-1 refuses a gate command after the subagent worker prefix", async () => {
    await expectShellFormRefused(
      "bash",
      () =>
        `export AIDLC_ROLE=worker AIDLC_BACKEND=subagent; cd . && ${ABORT_LINE}`,
      false,
    );
  });
});

describe("runner-plan PC-2: aidlc-run refuses decisions of a worker", () => {
  function intentRoot(): string {
    return realpathSync(
      makeRepo({
        [`memory-bank/intents/${INTENT}/requirements.md`]: `---\nintent: ${INTENT}\nstatus: construction\nautonomy: supervised\n---\n\n# Requirements\n`,
      }),
    );
  }

  function runRun(
    root: string,
    args: readonly string[],
    env: NodeJS.ProcessEnv,
  ): { status: number | null; stdout: string; stderr: string } {
    const result = spawnSync(NODE, [RUN_JS, ...args], {
      cwd: root,
      env,
      encoding: "utf8",
    });
    return {
      status: result.status,
      stdout: result.stdout,
      stderr: result.stderr,
    };
  }

  it("PC-2 refuses autonomy set at intent and project scope under AIDLC_ROLE=worker and keeps autonomy get", () => {
    const root = intentRoot();
    const before = snapshot(root);

    const intentSet = runRun(
      root,
      [
        "autonomy",
        "set",
        "--intent",
        INTENT,
        "--level",
        "supervised",
        "--set-by",
        "hana",
      ],
      workerEnv(),
    );
    const projectSet = runRun(
      root,
      [
        "autonomy",
        "set",
        "--project",
        "--level",
        "assisted",
        "--set-by",
        "hana",
      ],
      workerEnv(),
    );
    const get = runRun(
      root,
      ["autonomy", "get", "--intent", INTENT],
      workerEnv(),
    );

    expect(intentSet.status, intentSet.stderr).toBe(3);
    expect(intentSet.stderr).toContain("autonomy set");
    expect(intentSet.stderr).toMatch(/worker/i);
    expect(projectSet.status, projectSet.stderr).toBe(3);
    expect(snapshot(root)).toEqual(before);
    expect(existsSync(join(root, "memory-bank", "autonomy.yaml"))).toBe(false);
    expect(get.status, get.stderr).toBe(0);
  });

  it("PC-2 refuses answer under AIDLC_ROLE=worker and keeps decide-allowed", () => {
    const root = intentRoot();

    const answer = runRun(root, ["answer"], workerEnv());
    const decide = runRun(
      root,
      ["decide-allowed", "--intent", INTENT, "--kind", "checkpoint"],
      workerEnv(),
    );

    expect(answer.status, answer.stderr).toBe(3);
    expect(answer.stderr).toContain("answer");
    expect(answer.stderr).toMatch(/worker/i);
    expect(decide.status, decide.stderr).toBe(0);
  });

  it("PC-2 refuses inbox under AIDLC_ROLE=worker and leaves it to the coordinator", () => {
    const root = intentRoot();
    const before = snapshot(root);
    const coordinatorEnv: NodeJS.ProcessEnv = {
      PATH: SYSTEM_PATH,
      HOME: makeTempDir("aidlc-home-"),
    };

    const worker = runRun(root, ["inbox", "--intent", INTENT], workerEnv());
    const coordinator = runRun(
      root,
      ["inbox", "--intent", INTENT],
      coordinatorEnv,
    );

    expect(worker.status, worker.stderr).toBe(3);
    expect(worker.stdout).toBe("");
    expect(worker.stderr).toContain("inbox");
    expect(worker.stderr).toMatch(/worker/i);
    expect(snapshot(root)).toEqual(before);
    expect(coordinator.status, coordinator.stderr).not.toBe(3);
  });
});
