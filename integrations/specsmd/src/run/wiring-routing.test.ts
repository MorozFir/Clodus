// EN: Routing of `aidlc-run plan|next|state|cleanup` to the scheduler commands and of `aidlc-run ask|inbox|answer` to the
// EN: question commands; both `commands.stub.ts` files are gone and no source imports them (story aidlc-run-wiring AC-1).
// RU: Маршрутизация `aidlc-run plan|next|state|cleanup` в команды планировщика и `aidlc-run ask|inbox|answer` в команды
// RU: вопросов; оба файла `commands.stub.ts` удалены, и ни один исходник их не импортирует (история aidlc-run-wiring AC-1).
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { PACKAGE_ROOT } from "../shared/test-helpers.js";
import { runRunCli } from "./cli.js";
import {
  INTENT as QUESTIONS_INTENT,
  askArgs,
  eventsOfType,
  makeQuestionsRoot,
  questionLine,
  writeLog,
} from "./questions/test-helpers.js";
import {
  A,
  B,
  INTENT,
  fakePorts,
  makeIntentRoot,
} from "./scheduler/test-helpers.js";
import { cleanEnv, cleanupTempDirs, runDeps } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const SRC = join(PACKAGE_ROOT, "src");

interface Raw {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

// EN: Runs one `aidlc-run` command line in process in `cwd` with fake scheduler ports.
// RU: Выполняет одну командную строку `aidlc-run` в процессе в `cwd` с поддельными портами планировщика.
async function raw(cwd: string, argv: readonly string[]): Promise<Raw> {
  let stdout = "";
  let stderr = "";
  const code = await runRunCli(
    argv,
    {
      stdout: (text) => {
        stdout += text;
      },
      stderr: (text) => {
        stderr += text;
      },
      env: cleanEnv(),
      cwd,
    },
    runDeps({ ports: { scheduler: fakePorts().ports } }),
  );
  return { code, stdout, stderr };
}

function result(run: Raw): Record<string, unknown> {
  expect(run.code, `${run.stdout}\n${run.stderr}`).toBe(0);
  return (JSON.parse(run.stdout) as { result: Record<string, unknown> }).result;
}

function sourceFiles(dir = SRC): string[] {
  const files: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      files.push(...sourceFiles(path));
    } else if (name.endsWith(".ts")) {
      files.push(relative(SRC, path));
    }
  }
  return files.sort();
}

describe("aidlc-run routing of the scheduler and question commands", () => {
  it("aidlc-run-wiring#AC-1 plan, next, state and cleanup run the scheduler commands", async () => {
    const root = makeIntentRoot({ [A]: {}, [B]: { requires: [A] } });

    const plan = result(
      await raw(root, ["plan", "--intent", INTENT, "--json"]),
    );
    expect((plan["bolts"] as { id: string }[]).map((bolt) => bolt.id)).toEqual([
      A,
      B,
    ]);
    expect(plan["edges"]).toEqual([{ from: A, to: B }]);

    const next = result(
      await raw(root, ["next", "--intent", INTENT, "--json"]),
    );
    expect(next["ready"]).toEqual([A]);
    expect(next["running"]).toEqual([]);

    const state = result(
      await raw(root, ["state", "--intent", INTENT, "--json"]),
    );
    expect(state["runs"]).toEqual([]);

    const cleanup = result(
      await raw(root, ["cleanup", "--intent", INTENT, "--json"]),
    );
    expect(cleanup).toEqual({ removed: [], kept: [], absent: [] });
  });

  it("aidlc-run-wiring#AC-1 ask, inbox and answer run the question commands", async () => {
    const root = makeQuestionsRoot();
    writeLog(root, [questionLine({ id: "q-0000000a" })]);

    const inbox = await raw(root, [
      "inbox",
      "--intent",
      QUESTIONS_INTENT,
      "--json",
    ]);
    expect(inbox.code, inbox.stderr).toBe(0);
    expect(inbox.stdout).toContain("q-0000000a");

    const ask = await raw(root, askArgs());
    expect(ask.code, ask.stderr).toBe(0);
    expect(eventsOfType(root, "question")).toHaveLength(2);

    const answer = await raw(root, ["answer"]);
    expect(answer.code).toBe(2);
    expect(answer.stderr).not.toContain("not implemented");
  });

  it("aidlc-run-wiring#AC-1 both commands.stub.ts files are deleted and no source imports them", () => {
    for (const file of [
      "run/questions/commands.stub.ts",
      "run/scheduler/commands.stub.ts",
    ]) {
      expect(existsSync(join(SRC, file)), file).toBe(false);
    }
    const importing = sourceFiles().filter(
      (file) =>
        file !== "run/wiring-routing.test.ts" &&
        /from\s+["'][^"']*commands\.stub(?:\.js)?["']/.test(
          readFileSync(join(SRC, file), "utf8"),
        ),
    );
    expect(importing).toEqual([]);
  });
});
