// EN: Hygiene of the coordinator question log: questions of one intent only, the events commit under the log lock and
// EN: a branch check, back-off on a replayed Orca batch, a bounded `--timeout-ms` and `notify.command` validated at load.
// RU: Гигиена журнала вопросов координатора: вопросы только одного намерения, коммит событий под блокировкой журнала и с
// RU: проверкой ветки, отступ при повторной пачке Orca, ограниченный `--timeout-ms` и проверка `notify.command` при
// RU: загрузке.
import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { withEventLock } from "../../autonomy/events.js";
import {
  cleanupTempDirs,
  gitSync,
  makeExecutable,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import { CommitEventsError, commitCoordinatorEvents } from "./commit-events.js";
import {
  answeredLine,
  askArgs,
  at,
  baseEnv,
  batch,
  BOLT,
  coordinatorOrcaEnv,
  coordinatorRules,
  deliveryLine,
  eventsFile,
  eventsOfType,
  HUMAN,
  INTENT,
  isCall,
  listed,
  makeFakeOrca,
  makeQuestionsRepo,
  makeQuestionsRoot,
  ok,
  orcaMessage,
  questionBody,
  questionLine,
  rawLog,
  requirementsText,
  run,
  RUN,
  shownLine,
  valueAfter,
  WORKER_HANDLE,
  writeLog,
  type Env,
  type FakeOrca,
  type Json,
  type OrcaRule,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const OTHER_INTENT = "other-9f8e7d6c";
const EVENTS = `memory-bank/intents/${INTENT}/events.jsonl`;
// EN: Largest accepted `--timeout-ms`: the Node.js timer range 2147483647 minus the 30 s margin of an Orca call.
// RU: Наибольший допустимый `--timeout-ms`: диапазон таймера Node.js 2147483647 минус запас вызова Orca 30 с.
const TIMEOUT_BOUND = "2147453647";
// EN: Values above the bound: the next integer, the timer limit itself, the first overflow and a ten-digit value.
// RU: Значения выше границы: следующее целое, сам предел таймера, первое переполнение и десятизначное значение.
const ABOVE_BOUND = ["2147453648", "2147483647", "2147483648", "9999999999"];
// EN: Poll interval of `inbox --wait` (`POLL_MS` of `inbox.ts`).
// RU: Интервал опроса `inbox --wait` (`POLL_MS` из `inbox.ts`).
const POLL_MS = 250;
const INVALID_NOTIFY = "  enabled: true\n  command: []\n";

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

function line(record: Json): string {
  return `${JSON.stringify(record)}\n`;
}

// EN: Batch with a question body of the current intent (msg_cur) and one of another intent (msg_other).
// RU: Пачка с телом вопроса текущего намерения (msg_cur) и телом другого намерения (msg_other).
function mixedIntentOrca(): FakeOrca {
  return makeFakeOrca([
    {
      match: ["orchestration", "check"],
      lacks: ["--ack"],
      times: 1,
      stdout: batch("delivery_mix", [
        orcaMessage(
          "msg_cur",
          "question",
          JSON.stringify(questionBody({ id: "q-0a1b2c3d" })),
        ),
        orcaMessage(
          "msg_other",
          "question",
          JSON.stringify(
            questionBody({
              id: "q-0b0b0b0b",
              intent: OTHER_INTENT,
              question: "Approve the plan of the other intent?",
            }),
          ),
        ),
      ]),
    },
    ...coordinatorRules(),
  ]);
}

function ackCalls(orca: FakeOrca): string[][] {
  return orca
    .calls()
    .filter(
      (argv) =>
        isCall(argv, "orchestration", "check") && argv.includes("--ack"),
    );
}

describe("import of Orca questions of one intent", () => {
  it("question-log-hygiene#AC-1 does not add a question body of another intent to the current log", async () => {
    const root = makeQuestionsRoot();
    const orca = mixedIntentOrca();

    const items = listed(
      await run(root, ["inbox", "--intent", INTENT, "--json"], {
        env: coordinatorOrcaEnv(orca),
      }),
    );

    // EN: Control first: the body of the current intent is imported and listed.
    // RU: Сначала контроль: тело текущего намерения импортировано и выведено.
    const questions = eventsOfType(root, "question");
    expect(
      questions.map((event) => (event["source"] as Json)["message_id"]),
    ).toContain("msg_cur");
    expect(items.map((item) => item["id"])).toContain("q-0a1b2c3d");
    // EN: Repro: the body of the other intent leaves no question line and no seen entry in the log.
    // RU: Воспроизведение: тело другого намерения не оставляет в журнале ни строки вопроса, ни записи о просмотре.
    expect(questions).toHaveLength(1);
    expect(rawLog(root)).not.toContain("msg_other");
    expect(items.map((item) => item["id"])).toEqual(["q-0a1b2c3d"]);
    expect(ackCalls(orca).map((argv) => valueAfter(argv, "--ack"))).toEqual([
      "delivery_mix",
    ]);
  });

  it("question-log-hygiene#AC-1 warns once naming the message id and the other intent", async () => {
    const root = makeQuestionsRoot();
    const orca = mixedIntentOrca();

    const result = await run(root, ["inbox", "--intent", INTENT, "--json"], {
      env: coordinatorOrcaEnv(orca),
    });

    expect(result.exitCode, result.stderr).toBe(0);
    const warnings = result.stderr
      .split("\n")
      .filter((text) => text.includes("msg_other"));
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain(OTHER_INTENT);
  });

  it("question-log-hygiene AC-1 regression: imports a question body of the current intent", async () => {
    const root = makeQuestionsRoot();
    const body = questionBody({ id: "q-0a1b2c3d" });
    const orca = makeFakeOrca([
      {
        match: ["orchestration", "check"],
        lacks: ["--ack"],
        times: 1,
        stdout: batch("delivery_cur", [
          orcaMessage("msg_cur", "question", JSON.stringify(body)),
        ]),
      },
      ...coordinatorRules(),
    ]);

    const result = await run(root, ["inbox", "--intent", INTENT, "--json"], {
      env: coordinatorOrcaEnv(orca),
    });

    expect(result.exitCode, result.stderr).toBe(0);
    expect(eventsOfType(root, "question")).toEqual([
      expect.objectContaining({
        id: "q-0a1b2c3d",
        intent: INTENT,
        kind: "checkpoint",
        bolt: BOLT,
        source: expect.objectContaining({
          backend: "orca",
          message_id: "msg_cur",
        }) as unknown,
      }),
    ]);
  });

  it("question-log-hygiene AC-1 regression: imports a malformed body of the current intent as free text", async () => {
    const root = makeQuestionsRoot();
    const text = JSON.stringify(
      questionBody({ id: "not-a-question-id", question: "Malformed?" }),
    );
    const orca = makeFakeOrca([
      {
        match: ["orchestration", "check"],
        lacks: ["--ack"],
        times: 1,
        stdout: batch("delivery_bad", [
          orcaMessage("msg_bad", "question", text),
        ]),
      },
      ...coordinatorRules(),
    ]);

    const result = await run(root, ["inbox", "--intent", INTENT, "--json"], {
      env: coordinatorOrcaEnv(orca),
    });

    expect(result.exitCode, result.stderr).toBe(0);
    expect(eventsOfType(root, "question")).toEqual([
      expect.objectContaining({
        intent: INTENT,
        kind: null,
        bolt: null,
        question: text,
        options: [],
        source: expect.objectContaining({
          backend: "orca",
          message_id: "msg_bad",
        }) as unknown,
      }),
    ]);
  });
});

// EN: Coordinator repository whose requirements.md names `topicBranch` as git.topic_branch (none when `null`).
// RU: Репозиторий координатора, requirements.md которого называет `topicBranch` в git.topic_branch (нет при `null`).
function coordinatorRepo(topicBranch: string | null): string {
  const requirements =
    topicBranch === null
      ? requirementsText()
      : requirementsText(["git:", `  topic_branch: ${topicBranch}`]);
  return makeQuestionsRepo({
    files: { [`memory-bank/intents/${INTENT}/requirements.md`]: requirements },
  });
}

describe("events commit under the log lock and the branch check", () => {
  it("question-log-hygiene#AC-2 waits for the event lock before it stages and commits", async () => {
    // EN: Arrange: uncommitted event lines on the topic branch.
    // RU: Подготовка: незакоммиченные строки событий в тематической ветке.
    const root = coordinatorRepo("feature/demo");
    gitSync(root, "checkout", "-q", "-b", "feature/demo");
    writeFileSync(eventsFile(root), line(questionLine({ id: "q-0000000a" })));
    const head = gitSync(root, "rev-parse", "HEAD");
    let headWhileLocked = "";
    let commit: Promise<unknown> = Promise.resolve();

    // EN: Act: start the commit while the event lock is held and append one more line before the lock is released.
    // RU: Действие: запустить коммит, пока удерживается блокировка событий, и дописать еще строку до ее освобождения.
    await withEventLock(root, INTENT, async (append) => {
      commit = commitCoordinatorEvents(root, INTENT).then(
        (result): unknown => result,
        (error: unknown) => error,
      );
      await sleep(800);
      headWhileLocked = gitSync(root, "rev-parse", "HEAD");
      await append({ type: "shown", id: "q-0000000a", at: at(10) });
    });
    const outcome = await commit;

    // EN: Assert: nothing was committed while the lock was held; the commit holds both lines.
    // RU: Проверка: пока блокировка удерживалась, ничего не закоммичено; коммит содержит обе строки.
    expect(headWhileLocked).toBe(head);
    expect(outcome).toMatchObject({ committed: true });
    expect(gitSync(root, "rev-parse", "HEAD")).not.toBe(head);
    expect(gitSync(root, "status", "--porcelain", "--", EVENTS)).toBe("");
    expect(gitSync(root, "show", `HEAD:${EVENTS}`)).toContain('"type":"shown"');
  });

  it("question-log-hygiene#AC-2 refuses to commit on a branch other than git.topic_branch and creates no commit", async () => {
    const root = coordinatorRepo("feature/demo");
    gitSync(root, "checkout", "-q", "-b", "feature/demo");
    writeFileSync(eventsFile(root), line(questionLine({ id: "q-0000000a" })));
    // EN: Control first: on the topic branch the lines are committed.
    // RU: Сначала контроль: в тематической ветке строки коммитятся.
    const control = await commitCoordinatorEvents(root, INTENT);
    expect(control.committed).toBe(true);
    gitSync(root, "checkout", "-q", "-b", "feature/other");
    appendFileSync(eventsFile(root), line(shownLine("q-0000000a", at(10))));
    const head = gitSync(root, "rev-parse", "HEAD");

    const outcome = await commitCoordinatorEvents(root, INTENT).then(
      (result): unknown => result,
      (error: unknown) => error,
    );

    const message = outcome instanceof Error ? outcome.message : "";
    expect(outcome, JSON.stringify(outcome)).toBeInstanceOf(CommitEventsError);
    expect(message).toContain("feature/demo");
    expect(message).toContain("feature/other");
    expect(gitSync(root, "rev-parse", "HEAD")).toBe(head);
    expect(gitSync(root, "status", "--porcelain", "--", EVENTS)).toBe(
      `M ${EVENTS}`,
    );
  });

  it("question-log-hygiene AC-2 regression: commits on the branch named by git.topic_branch", async () => {
    const root = coordinatorRepo("feature/demo");
    gitSync(root, "checkout", "-q", "-b", "feature/demo");
    writeFileSync(eventsFile(root), line(questionLine({ id: "q-0000000a" })));

    const result = await commitCoordinatorEvents(root, INTENT);

    expect(result.committed).toBe(true);
    expect(result.sha).toBe(gitSync(root, "rev-parse", "HEAD"));
    expect(gitSync(root, "rev-parse", "--abbrev-ref", "HEAD")).toBe(
      "feature/demo",
    );
    expect(gitSync(root, "status", "--porcelain", "--", EVENTS)).toBe("");
  });

  it("question-log-hygiene AC-2 regression: commits on the current branch when requirements.md names no git.topic_branch", async () => {
    const root = coordinatorRepo(null);
    gitSync(root, "checkout", "-q", "-b", "feature/legacy");
    writeFileSync(eventsFile(root), line(questionLine({ id: "q-0000000a" })));

    const result = await commitCoordinatorEvents(root, INTENT);

    expect(result.committed).toBe(true);
    expect(gitSync(root, "rev-parse", "--abbrev-ref", "HEAD")).toBe(
      "feature/legacy",
    );
    expect(gitSync(root, "status", "--porcelain", "--", EVENTS)).toBe("");
  });
});

const quote = (value: string): string => `'${value.split("'").join("'\\''")}'`;

// EN: Fake Orca of the replay tests: `kinds` lists its calls in order as `wait` (`check --wait`), `read` (`check`),
// EN: `ack` (`check --ack`) or `other`.
// RU: Поддельная Orca тестов повтора: `kinds` перечисляет ее вызовы по порядку как `wait` (`check --wait`), `read`
// RU: (`check`), `ack` (`check --ack`) или `other`.
interface ReplayingOrca extends FakeOrca {
  readonly kinds: () => string[];
}

/**
 * EN: Orca whose acknowledgement always fails, so every `check` replays the same batch of an already imported question.
 * EN: It is a plain shell script (no Node.js start per call), so a read and its acknowledgement cost a few milliseconds
 * EN: and the number of reads in a wait reflects the sleeps of the caller, not the speed of the fake.
 * RU: Orca, у которой подтверждение всегда завершается сбоем, поэтому каждый `check` повторяет ту же пачку уже
 * RU: импортированного вопроса. Это простой сценарий оболочки (без запуска Node.js на вызов), поэтому чтение и его
 * RU: подтверждение занимают несколько миллисекунд, и число чтений за ожидание отражает паузы вызывающего, а не
 * RU: скорость подделки.
 */
function replayingOrca(): ReplayingOrca {
  const dir = makeTempDir("aidlc-replaying-orca-");
  const log = join(dir, "orca-replaying.calls.log");
  const batchPath = join(dir, "orca-replaying.batch.json");
  writeFileSync(
    batchPath,
    `${JSON.stringify(
      ok({
        runId: RUN,
        deliveryId: "delivery_replayed",
        count: 1,
        timedOut: false,
        replayed: true,
        messages: [
          orcaMessage(
            "msg_q1",
            "question",
            JSON.stringify(questionBody({ id: "q-0a1b2c3d" })),
          ),
        ],
      }),
    )}\n`,
  );
  const ackFailed = JSON.stringify({
    ok: false,
    error: { code: "unavailable", message: "ack refused" },
  });
  const command = join(dir, "orca-replaying");
  writeFileSync(
    command,
    [
      "#!/bin/sh",
      'case " $* " in',
      `  *" --ack "*) echo ack >> ${quote(log)}; echo ${quote(ackFailed)}; exit 1 ;;`,
      `  *" check "*" --wait "*) echo wait >> ${quote(log)}; cat ${quote(batchPath)}; exit 0 ;;`,
      `  *" check "*) echo read >> ${quote(log)}; cat ${quote(batchPath)}; exit 0 ;;`,
      "esac",
      `echo other >> ${quote(log)}`,
      `echo ${quote('{"ok":false,"error":{"code":"unsupported","message":"no rule"}}')}`,
      "exit 1",
      "",
    ].join("\n"),
  );
  makeExecutable(command);
  const kinds = (): string[] =>
    existsSync(log)
      ? readFileSync(log, "utf8")
          .split("\n")
          .filter((entry) => entry !== "")
      : [];
  return { command, calls: () => kinds().map((kind) => [kind]), kinds };
}

// EN: Log where the question of the replayed batch is already imported and shown.
// RU: Журнал, в котором вопрос повторяемой пачки уже импортирован и показан.
function seedImportedQuestion(root: string): void {
  writeLog(root, [
    questionLine({
      id: "q-0a1b2c3d",
      source: {
        backend: "orca",
        message_id: "msg_q1",
        terminal: WORKER_HANDLE,
        run: RUN,
      },
    }),
    shownLine("q-0a1b2c3d", at(-30)),
  ]);
}

function stateFileOf(id: string): string {
  return `memory-bank/bolts/${BOLT}/run/questions/${id}.json`;
}

const RESUME_ID = "q-0000abcd";

const ANSWERED_ASK: OrcaRule = {
  match: ["orchestration", "ask"],
  stdout: ok({
    answer: JSON.stringify({
      schema: "aidlc-answer/v1",
      id: "@@QID@@",
      option: "approve",
      text: null,
      decided_by: "human",
    }),
    messageId: "msg_q9",
    timedOut: false,
  }),
};

// EN: Root with an unshown question (inbox --wait returns at once) and the state file of a timed-out worker question.
// RU: Корень с непоказанным вопросом (inbox --wait сразу возвращается) и файлом состояния вопроса рабочего с истекшим
// RU: тайм-аутом.
function timeoutRoot(): string {
  const root = makeQuestionsRoot();
  writeLog(root, [questionLine({ id: "q-0000000a" })]);
  writeFiles(root, {
    [stateFileOf(RESUME_ID)]: `${JSON.stringify({
      id: RESUME_ID,
      intent: INTENT,
      bolt: BOLT,
      message_id: "msg_q9",
      status: "timed-out",
      question: null,
      retry_request: null,
    })}\n`,
  });
  return root;
}

function workerEnv(orca: FakeOrca) {
  return baseEnv({
    AIDLC_ROLE: "worker",
    AIDLC_BACKEND: "orca",
    ORCA_CLI_COMMAND: orca.command,
    ORCA_TERMINAL_HANDLE: WORKER_HANDLE,
  });
}

interface TimeoutCommand {
  readonly label: string;
  readonly argv: (value: string) => string[];
  readonly env: (orca: FakeOrca) => Env;
}

const TIMEOUT_COMMANDS: readonly TimeoutCommand[] = [
  {
    label: "ask",
    argv: (value) => askArgs(["--timeout-ms", value]),
    env: workerEnv,
  },
  {
    label: "ask --resume",
    argv: (value) => ["ask", "--resume", RESUME_ID, "--timeout-ms", value],
    env: workerEnv,
  },
  {
    label: "inbox --wait",
    argv: (value) => [
      "inbox",
      "--intent",
      INTENT,
      "--wait",
      "--timeout-ms",
      value,
      "--json",
    ],
    env: (orca) => coordinatorOrcaEnv(orca),
  },
];

describe("back-off and bounds of the Orca question path", () => {
  it("question-log-hygiene#AC-3 backs off after a failed ack of a replayed batch during inbox --wait", async () => {
    const root = makeQuestionsRoot();
    seedImportedQuestion(root);
    const orca = replayingOrca();
    const waitMs = 3000;

    const result = await run(
      root,
      [
        "inbox",
        "--intent",
        INTENT,
        "--wait",
        "--timeout-ms",
        String(waitMs),
        "--json",
      ],
      { env: coordinatorOrcaEnv(orca), now: "clock" },
    );

    // EN: Assert: a poll interval of sleep follows every read of the replayed batch whose acknowledgement failed, so the
    // EN: `check --wait` reads stay within waitMs / POLL_MS + 1; without the sleep the near-free fake is read hundreds of
    // EN: times.
    // RU: Проверка: после каждого чтения повторяемой пачки с неудачным подтверждением следует пауза в интервал опроса,
    // RU: поэтому чтений `check --wait` не больше waitMs / POLL_MS + 1; без паузы почти бесплатная подделка читается
    // RU: сотни раз.
    expect(result.exitCode, "inbox --wait exit code").toBe(0);
    const waits = orca.kinds().filter((kind) => kind === "wait");
    expect(waits.length, "check --wait reads").toBeLessThanOrEqual(
      waitMs / POLL_MS + 1,
    );
    expect(eventsOfType(root, "question")).toHaveLength(1);
  }, 30_000);

  it("question-log-hygiene#AC-3 warns once about a failed ack in one inbox call", async () => {
    const root = makeQuestionsRoot();
    seedImportedQuestion(root);
    const orca = replayingOrca();

    const result = await run(
      root,
      ["inbox", "--intent", INTENT, "--wait", "--timeout-ms", "1500", "--json"],
      { env: coordinatorOrcaEnv(orca), now: "clock" },
    );

    expect(result.exitCode, "inbox --wait exit code").toBe(0);
    expect(orca.kinds()).toContain("ack");
    const warnings = result.stderr
      .split("\n")
      .filter((text) => text.includes("--ack"));
    expect(warnings).toHaveLength(1);
  }, 30_000);

  it("question-log-hygiene#AC-3 refuses --timeout-ms above 2147453647 for ask, ask --resume and inbox --wait with exit 2", async () => {
    // EN: Control first: the bound itself reaches Orca unchanged.
    // RU: Сначала контроль: сама граница доходит до Orca без изменений.
    const controlRoot = timeoutRoot();
    const controlOrca = makeFakeOrca([ANSWERED_ASK, ...coordinatorRules()]);
    const control = await run(
      controlRoot,
      askArgs(["--timeout-ms", TIMEOUT_BOUND]),
      { env: workerEnv(controlOrca) },
    );
    expect(control.exitCode, "control: ask at the bound").toBe(0);
    expect(valueAfter(controlOrca.calls()[0] ?? [], "--timeout-ms")).toBe(
      TIMEOUT_BOUND,
    );

    // EN: Repro: each value above the bound exits 2 naming the bound before any Orca call.
    // RU: Воспроизведение: каждое значение выше границы дает код 2 с названием границы до любого вызова Orca.
    for (const value of ABOVE_BOUND) {
      for (const command of TIMEOUT_COMMANDS) {
        const label = `${command.label} --timeout-ms ${value}`;
        const root = timeoutRoot();
        const orca = makeFakeOrca([ANSWERED_ASK, ...coordinatorRules()]);
        const before = rawLog(root);

        const result = await run(root, command.argv(value), {
          env: command.env(orca),
        });

        // EN: The messages omit stderr: the Orca error of the current code would be read as a test timeout.
        // RU: Сообщения не содержат stderr: ошибка Orca текущего кода была бы принята за тайм-аут теста.
        expect(result.exitCode, `${label}: exit code`).toBe(2);
        expect(
          result.stderr.includes(TIMEOUT_BOUND),
          `${label}: stderr names the bound`,
        ).toBe(true);
        expect(orca.calls(), label).toEqual([]);
        expect(rawLog(root), label).toBe(before);
      }
    }
  }, 60_000);

  it("question-log-hygiene AC-3 regression: accepts --timeout-ms 2147453647", async () => {
    const askRoot = timeoutRoot();
    const askOrca = makeFakeOrca([ANSWERED_ASK]);
    const ask = await run(askRoot, askArgs(["--timeout-ms", TIMEOUT_BOUND]), {
      env: workerEnv(askOrca),
    });
    expect(ask.exitCode, ask.stderr).toBe(0);
    expect(valueAfter(askOrca.calls()[0] ?? [], "--timeout-ms")).toBe(
      TIMEOUT_BOUND,
    );

    const resumeRoot = timeoutRoot();
    const resumeOrca = makeFakeOrca([ANSWERED_ASK]);
    const resume = await run(
      resumeRoot,
      ["ask", "--resume", RESUME_ID, "--timeout-ms", TIMEOUT_BOUND],
      { env: workerEnv(resumeOrca) },
    );
    expect(resume.exitCode, resume.stderr).toBe(0);
    const resumeCall = resumeOrca.calls()[0] ?? [];
    expect(valueAfter(resumeCall, "--resume")).toBe("msg_q9");
    expect(valueAfter(resumeCall, "--timeout-ms")).toBe(TIMEOUT_BOUND);

    const inboxRoot = timeoutRoot();
    const inbox = await run(inboxRoot, [
      "inbox",
      "--intent",
      INTENT,
      "--wait",
      "--timeout-ms",
      TIMEOUT_BOUND,
      "--json",
    ]);
    expect(listed(inbox).map((item) => item["id"])).toEqual(["q-0000000a"]);
  });
});

// EN: Root with an invalid `notify.command` and questions for each mode of `answer` (session backend, no Orca call).
// RU: Корень с неверным `notify.command` и вопросами для каждого режима `answer` (бэкенд session, без вызовов Orca).
function invalidNotifyRoot(): string {
  const root = makeQuestionsRoot({ notify: INVALID_NOTIFY });
  writeLog(root, [
    questionLine({ id: "q-0000000a" }),
    shownLine("q-0000000a", at(-100)),
    questionLine({ id: "q-0000000b" }),
    answeredLine("q-0000000b", at(-60)),
    deliveryLine("q-0000000b", at(-60)),
    questionLine({ id: "q-0000000c" }),
    answeredLine("q-0000000c", at(-60)),
    deliveryLine("q-0000000c", at(-60), {
      status: "pending",
      method: "resume",
      error: null,
    }),
  ]);
  return root;
}

describe("notify.command validated at load", () => {
  it("question-log-hygiene#AC-3 answer exits 5 naming notify.command when the notify block is invalid", async () => {
    const cases: { label: string; argv: string[] }[] = [
      {
        label: "answer",
        argv: [
          "answer",
          "q-0000000a",
          "--intent",
          INTENT,
          "--option",
          "approve",
          "--approved-by",
          HUMAN,
        ],
      },
      {
        label: "answer --redeliver",
        argv: ["answer", "q-0000000b", "--intent", INTENT, "--redeliver"],
      },
      {
        label: "answer --confirm-delivery",
        argv: [
          "answer",
          "q-0000000c",
          "--intent",
          INTENT,
          "--confirm-delivery",
        ],
      },
    ];
    for (const item of cases) {
      const root = invalidNotifyRoot();
      const before = rawLog(root);

      const result = await run(root, item.argv);

      expect(result.exitCode, `${item.label}: ${result.stderr}`).toBe(5);
      expect(result.stderr, item.label).toContain("notify.command");
      expect(rawLog(root), item.label).toBe(before);
    }
  });

  it("question-log-hygiene#AC-3 inbox --undelivered exits 5 naming notify.command when the notify block is invalid", async () => {
    const root = invalidNotifyRoot();
    const before = rawLog(root);

    const result = await run(root, [
      "inbox",
      "--intent",
      INTENT,
      "--undelivered",
      "--json",
    ]);

    expect(result.exitCode, result.stderr).toBe(5);
    expect(result.stderr).toContain("notify.command");
    expect(rawLog(root)).toBe(before);
  });

  it("question-log-hygiene#AC-3 inbox --import-result exits 5 naming notify.command when the notify block is invalid", async () => {
    const root = invalidNotifyRoot();
    const before = rawLog(root);
    const file = join(makeTempDir("aidlc-result-"), "result.md");
    writeFileSync(file, "Stage plan finished without a question.\n");

    const result = await run(root, [
      "inbox",
      "--intent",
      INTENT,
      "--import-result",
      file,
      "--agent-id",
      "agent-1",
    ]);

    expect(result.exitCode, result.stderr).toBe(5);
    expect(result.stderr).toContain("notify.command");
    expect(rawLog(root)).toBe(before);
  });
});
