// EN: Repro tests of the verify round 2 findings on the question commands: the retry key of a worker ask in the form
// EN: Orca accepts, and the wake target limited to the asker Orca names in the reply.
// RU: Тесты-воспроизведения замечаний второго раунда проверки по командам вопросов: ключ повтора `ask` рабочего в форме,
// RU: которую принимает Orca, и адресат пробуждения, ограниченный спрашивающим, которого Orca называет в ответе.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeExecutable,
  makeTempDir,
  PACKAGE_ROOT,
} from "../../shared/test-helpers.js";
import {
  askArgs,
  at,
  baseEnv,
  batch,
  BOLT,
  coordinatorOrcaEnv,
  coordinatorRules,
  eventsOfType,
  HUMAN,
  idleWaitRule,
  INTENT,
  isCall,
  makeFakeOrca,
  makeQuestionsRoot,
  ok,
  orcaMessage,
  run,
  sendRule,
  valueAfter,
  WORKER_HANDLE,
  type FakeOrca,
  type Json,
  type OrcaRule,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STRICT_SCRIPT = join(
  PACKAGE_ROOT,
  "testdata",
  "human-interface-questions-44ef99e2",
  "fake-orca-strict.mjs",
);

const quote = (value: string): string => `'${value.split("'").join("'\\''")}'`;

/**
 * EN: Strict fake Orca (`fake-orca-strict.mjs`): rejects a `--retry-request` value that is not a UUID like Orca 1.4.230,
 * EN: otherwise answers from `rules`.
 * RU: Строгая поддельная Orca (`fake-orca-strict.mjs`): отклоняет значение `--retry-request`, не являющееся UUID, как
 * RU: Orca 1.4.230, иначе отвечает по `rules`.
 */
function makeStrictOrca(rules: readonly OrcaRule[]): FakeOrca {
  const dir = makeTempDir("aidlc-strict-orca-");
  const logPath = join(dir, "orca.calls.jsonl");
  const scenarioPath = join(dir, "orca.scenario.json");
  writeFileSync(scenarioPath, JSON.stringify({ rules }));
  const command = join(dir, "orca-strict");
  writeFileSync(
    command,
    [
      "#!/bin/sh",
      `export FAKE_ORCA_LOG=${quote(logPath)}`,
      `export FAKE_ORCA_SCENARIO=${quote(scenarioPath)}`,
      `exec ${quote(process.execPath)} ${quote(STRICT_SCRIPT)} "$@"`,
      "",
    ].join("\n"),
  );
  makeExecutable(command);
  const calls = (): string[][] =>
    (existsSync(logPath) ? readFileSync(logPath, "utf8") : "")
      .split("\n")
      .filter((line) => line !== "")
      .map((line) => (JSON.parse(line) as { argv: string[] }).argv);
  return { command, calls };
}

const ANSWERED: OrcaRule = {
  match: ["orchestration", "ask"],
  stdout: ok({
    answer: JSON.stringify({
      id: "@@QID@@",
      option: "approve",
      text: null,
      decided_by: "human",
    }),
    messageId: "msg_q1",
    timedOut: false,
  }),
};

function workerEnv(orca: FakeOrca) {
  return baseEnv({
    AIDLC_ROLE: "worker",
    AIDLC_BACKEND: "orca",
    ORCA_CLI_COMMAND: orca.command,
    ORCA_TERMINAL_HANDLE: WORKER_HANDLE,
  });
}

function askCalls(orca: FakeOrca): string[][] {
  return orca.calls().filter((argv) => isCall(argv, "orchestration", "ask"));
}

function questionIdOf(argv: readonly string[]): string {
  return String(
    (JSON.parse(valueAfter(argv, "--question") ?? "{}") as Json)["id"],
  );
}

describe("retry key of a worker ask", () => {
  it("sends the first ask with a UUID retry key that the strict Orca accepts and stores it in the question state file", async () => {
    const root = makeQuestionsRoot();
    const orca = makeStrictOrca([ANSWERED]);

    const result = await run(root, askArgs(), { env: workerEnv(orca) });

    expect(result.exitCode, result.stderr).toBe(0);
    const asks = askCalls(orca);
    expect(asks).toHaveLength(1);
    const key = valueAfter(asks[0] ?? [], "--retry-request") ?? "";
    expect(key).toMatch(UUID);
    const id = questionIdOf(asks[0] ?? []);
    expect(JSON.parse(result.stdout) as Json).toMatchObject({
      id,
      option: "approve",
    });
    const state = readFileSync(
      join(
        root,
        "memory-bank",
        "bolts",
        BOLT,
        "run",
        "questions",
        `${id}.json`,
      ),
      "utf8",
    );
    expect(state).toContain(key);
  });

  it("reuses the same UUID retry key when resuming a question whose blocking ask died", async () => {
    const root = makeQuestionsRoot();
    const orca = makeStrictOrca([
      {
        match: ["orchestration", "ask"],
        times: 1,
        exitCode: 137,
        stderr: "Killed",
      },
      ANSWERED,
    ]);
    const env = workerEnv(orca);

    const died = await run(root, askArgs(), { env });
    const id = questionIdOf(askCalls(orca)[0] ?? []);
    const resumed = await run(root, ["ask", "--resume", id], { env });

    expect(died.exitCode).not.toBe(0);
    expect(resumed.exitCode, resumed.stderr).toBe(0);
    expect(JSON.parse(resumed.stdout) as Json).toMatchObject({
      id,
      option: "approve",
    });
    const keys = askCalls(orca).map((argv) =>
      valueAfter(argv, "--retry-request"),
    );
    expect(keys).toHaveLength(2);
    expect(keys[0] ?? "").toMatch(UUID);
    expect(keys[1]).toBe(keys[0]);
  });

  it("uses a different UUID retry key for each question", async () => {
    const root = makeQuestionsRoot();
    const orca = makeStrictOrca([ANSWERED]);
    const env = workerEnv(orca);

    const first = await run(root, askArgs(), { env });
    const second = await run(root, askArgs(), { env });

    expect(first.exitCode, first.stderr).toBe(0);
    expect(second.exitCode, second.stderr).toBe(0);
    const asks = askCalls(orca);
    expect(asks).toHaveLength(2);
    const keys = asks.map((argv) => valueAfter(argv, "--retry-request") ?? "");
    for (const key of keys) {
      expect(key).toMatch(UUID);
    }
    expect(keys[1]).not.toBe(keys[0]);
    expect(questionIdOf(asks[1] ?? [])).not.toBe(questionIdOf(asks[0] ?? []));
  });
});

describe("wake target limited to the reply asker", () => {
  it("sends no terminal call and records a failed delivery when the reply names no asker although the row has a sender terminal", async () => {
    const root = makeQuestionsRoot();
    const body = JSON.stringify({
      schema: "aidlc-question/v1",
      id: "q-0badc0e1",
      intent: INTENT,
      kind: "procedural",
      bolt: null,
      stage: null,
      question: "Apply the lint fix?",
      options: ["fix", "skip"],
      recommendation: "fix",
      asked_at: at(-60),
    });
    const orca: FakeOrca = makeFakeOrca([
      {
        match: ["orchestration", "check"],
        lacks: ["--ack"],
        times: 1,
        stdout: batch("delivery_e2", [
          orcaMessage("msg_esc2", "escalation", body, {
            from_handle: WORKER_HANDLE,
            subject: "lint",
            thread_id: null,
          }),
        ]),
      },
      {
        match: ["orchestration", "reply"],
        stdout: ok({
          message: { id: "msg_reply_2", type: "status" },
          duplicate: false,
        }),
      },
      idleWaitRule(WORKER_HANDLE),
      sendRule(WORKER_HANDLE),
      ...coordinatorRules(),
    ]);
    const env = coordinatorOrcaEnv(orca);
    const inbox = await run(root, ["inbox", "--intent", INTENT, "--json"], {
      env,
    });
    expect(inbox.exitCode, inbox.stderr).toBe(0);

    await run(
      root,
      [
        "answer",
        "q-0badc0e1",
        "--intent",
        INTENT,
        "--option",
        "fix",
        "--approved-by",
        HUMAN,
      ],
      { env },
    );

    expect(
      orca.calls().filter((argv) => isCall(argv, "orchestration", "reply")),
    ).toHaveLength(1);
    expect(orca.calls().filter((argv) => isCall(argv, "terminal"))).toEqual([]);
    expect(eventsOfType(root, "answered")).toHaveLength(1);
    const deliveries = eventsOfType(root, "delivery");
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]).toMatchObject({ id: "q-0badc0e1", status: "failed" });
  });
});
