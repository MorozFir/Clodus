// EN: Tests of the real Orca client against a fake process runner: argument arrays and parsing of the `--json` output
// EN: (worktree-provider-orca-git AC-1). No `orca` binary is started.
// RU: Тесты настоящего клиента Orca с поддельным запуском процесса: массивы аргументов и разбор вывода `--json`
// RU: (worktree-provider-orca-git AC-1). Программа `orca` не запускается.
import { describe, expect, it } from "vitest";
import {
  createOrcaClient,
  type OrcaExec,
  type OrcaExecResult,
} from "./orca-client.js";
import { resolveOrcaBinary } from "../../run/orca-binary.js";

// EN: Amended by bolt-execution-runner-44ef99e2 (orca-binary-resolution): the client runs the binary of the single
// EN: resolver for the environment of the process, not a literal `orca`.
// RU: Изменено болтом bolt-execution-runner-44ef99e2 (orca-binary-resolution): клиент запускает программу единого
// RU: разрешения для окружения процесса, а не литерал `orca`.
const binary = (): string => resolveOrcaBinary(process.env, process.platform);

interface Recorded {
  readonly argv: readonly string[];
  readonly cwd: string | undefined;
}

// EN: A runner that answers every call with `result` (or rejects) and records the calls.
// RU: Запуск, отвечающий на каждый вызов `result` (или отклоняющий promise) и записывающий вызовы.
function fakeExec(answer: OrcaExecResult | Error): {
  exec: OrcaExec;
  calls: Recorded[];
} {
  const calls: Recorded[] = [];
  const exec: OrcaExec = (argv, options) => {
    calls.push({ argv: [...argv], cwd: options?.cwd });
    return answer instanceof Error
      ? Promise.reject(answer)
      : Promise.resolve(answer);
  };
  return { exec, calls };
}

function ok(result: unknown): OrcaExecResult {
  return {
    status: 0,
    stdout: `${JSON.stringify({ id: "x", ok: true, result })}\n`,
    stderr: "",
  };
}

describe("createOrcaClient", () => {
  it("worktree-provider-orca-git AC-1 create runs orca worktree create with name, base branch, parent worktree and --json", async () => {
    const { exec, calls } = fakeExec(
      ok({
        worktree: {
          path: "/w/feature-x",
          branch: "refs/heads/acct/feature-x",
          head: "abc123",
        },
      }),
    );
    const client = createOrcaClient({ exec, cwd: "/repo" });
    await client.create({
      name: "feature/x",
      baseBranch: "origin/dev",
      parentBranch: "dev",
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.argv).toEqual([
      binary(),
      "worktree",
      "create",
      "--name",
      "feature/x",
      "--base-branch",
      "origin/dev",
      "--parent-worktree",
      "branch:dev",
      "--json",
    ]);
    expect(calls[0]?.cwd).toBe("/repo");
  });

  it("worktree-provider-orca-git AC-1 create without a parent omits --parent-worktree", async () => {
    const { exec, calls } = fakeExec(
      ok({ worktree: { path: "/w/x", branch: "refs/heads/a/x", head: "h" } }),
    );
    await createOrcaClient({ exec }).create({
      name: "x",
      baseBranch: "main",
    });
    expect(calls[0]?.argv).toEqual([
      binary(),
      "worktree",
      "create",
      "--name",
      "x",
      "--base-branch",
      "main",
      "--json",
    ]);
  });

  it("worktree-provider-orca-git AC-1 create returns the path, the branch without refs/heads/ and the head", async () => {
    const { exec } = fakeExec(
      ok({
        worktree: {
          path: "/w/feature-x",
          branch: "refs/heads/acct/feature-x",
          head: "abc123",
        },
      }),
    );
    const created = await createOrcaClient({ exec }).create({
      name: "feature/x",
      baseBranch: "dev",
    });
    expect(created).toEqual({
      path: "/w/feature-x",
      branch: "acct/feature-x",
      head: "abc123",
    });
  });

  it("worktree-provider-orca-git AC-1 create rejects with the error output when orca exits non-zero", async () => {
    const { exec } = fakeExec({
      status: 1,
      stdout: "",
      stderr: "repository not found",
    });
    await expect(
      createOrcaClient({ exec }).create({ name: "x", baseBranch: "dev" }),
    ).rejects.toThrow(/repository not found/);
  });

  it("worktree-provider-orca-git AC-1 create rejects when the output is not the expected JSON", async () => {
    const { exec } = fakeExec({ status: 0, stdout: "not json", stderr: "" });
    await expect(
      createOrcaClient({ exec }).create({ name: "x", baseBranch: "dev" }),
    ).rejects.toThrow();
  });

  it("worktree-provider-orca-git AC-1 status runs orca status --json and reports a reachable runtime", async () => {
    const { exec, calls } = fakeExec(
      ok({ runtime: { state: "ready", reachable: true } }),
    );
    const status = await createOrcaClient({ exec }).status();
    expect(calls[0]?.argv).toEqual([binary(), "status", "--json"]);
    expect(status).toEqual({ reachable: true });
  });

  it("worktree-provider-orca-git AC-4 status reports an unreachable runtime with a reason", async () => {
    const { exec } = fakeExec(
      ok({ runtime: { state: "stopped", reachable: false } }),
    );
    const status = await createOrcaClient({ exec }).status();
    expect(status.reachable).toBe(false);
    expect(status.reason ?? "").not.toBe("");
  });

  it("worktree-provider-orca-git AC-4 status reports an unreachable runtime when the orca program cannot be started", async () => {
    const { exec } = fakeExec(new Error("cannot start orca: ENOENT"));
    const status = await createOrcaClient({ exec }).status();
    expect(status.reachable).toBe(false);
    expect(status.reason).toContain("ENOENT");
  });

  it("worktree-provider-orca-git AC-4 status reports an unreachable runtime when orca exits non-zero", async () => {
    const { exec } = fakeExec({
      status: 1,
      stdout: "",
      stderr: "runtime is not running",
    });
    const status = await createOrcaClient({ exec }).status();
    expect(status.reachable).toBe(false);
    expect(status.reason).toContain("runtime is not running");
  });

  it("worktree-provider-orca-git AC-5 remove runs orca worktree rm for the worktree path", async () => {
    const { exec, calls } = fakeExec(ok({}));
    await createOrcaClient({ exec }).remove("/w/feature-x");
    expect(calls[0]?.argv).toEqual([
      binary(),
      "worktree",
      "rm",
      "--worktree",
      "path:/w/feature-x",
      "--json",
    ]);
  });

  it("worktree-provider-orca-git AC-5 remove rejects when orca exits non-zero", async () => {
    const { exec } = fakeExec({ status: 1, stdout: "", stderr: "busy" });
    await expect(createOrcaClient({ exec }).remove("/w/x")).rejects.toThrow(
      /busy/,
    );
  });

  it("worktree-provider-orca-git AC-5 list runs orca worktree list --json and maps path, branch and head", async () => {
    const { exec, calls } = fakeExec(
      ok({
        worktrees: [
          { path: "/r", branch: "refs/heads/dev", head: "h1" },
          { path: "/w/x", branch: "refs/heads/a/x", head: "h2" },
        ],
      }),
    );
    const listed = await createOrcaClient({ exec }).list();
    expect(calls[0]?.argv).toEqual([binary(), "worktree", "list", "--json"]);
    expect(listed).toEqual([
      { path: "/r", branch: "dev", head: "h1" },
      { path: "/w/x", branch: "a/x", head: "h2" },
    ]);
  });
});
