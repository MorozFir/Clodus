// EN: `aidlc-run inbox`: listing of pending questions, shown lines, waiting, aborted bolts, the coordinator work tree
// EN: and the human-readable form.
// RU: `aidlc-run inbox`: список ожидающих вопросов, строки shown, ожидание, прерванные болты, рабочее дерево
// RU: координатора и форма для чтения человеком.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import { hookState, writeState } from "../../hook/test-helpers.js";
import {
  addWorktree,
  answeredLine,
  askArgs,
  at,
  batch,
  BOLT,
  BOLT_B,
  BOLT_C,
  coordinatorOrcaEnv,
  coordinatorRules,
  eventsFile,
  eventsOfType,
  HUMAN,
  INTENT,
  isCall,
  listed,
  makeFakeOrca,
  makeQuestionsRepo,
  makeQuestionsRoot,
  NOW,
  orcaMessage,
  parseJson,
  questionBody,
  questionLine,
  rawLog,
  readEvents,
  requirementsText,
  run,
  runningEntry,
  shownLine,
  STAGE,
  writeLog,
  writeRunState,
  type Json,
} from "./test-helpers.js";
import {
  COORDINATOR_HANDLE,
  ok,
  RUN,
  valueAfter,
  WORKER_HANDLE,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

describe("inbox listing", () => {
  it("lists unanswered questions oldest first with their fields, needs and rule, and appends shown lines", async () => {
    const root = makeQuestionsRoot({ level: "assisted" });
    writeLog(root, [
      questionLine({
        id: "q-0000000b",
        kind: "procedural",
        bolt: BOLT_B,
        stage: "implement",
        question: "Resume after the red gate?",
        options: ["resume", "stop"],
        recommendation: "resume",
        asked_at: at(-60),
      }),
      questionLine({ id: "q-0000000a", asked_at: at(-120) }),
      questionLine({
        id: "q-0000000c",
        asked_at: at(-30),
        question: "Seen before?",
      }),
      shownLine("q-0000000c", at(-20)),
      questionLine({ id: "q-0000000d", asked_at: at(-200) }),
      answeredLine("q-0000000d", at(-100), { level: "assisted" }),
    ]);

    const items = listed(
      await run(root, ["inbox", "--intent", INTENT, "--json"]),
    );

    expect(items.map((item) => item["id"])).toEqual([
      "q-0000000a",
      "q-0000000b",
      "q-0000000c",
    ]);
    expect(items[0]).toMatchObject({
      id: "q-0000000a",
      kind: "checkpoint",
      bolt: BOLT,
      stage: STAGE,
      question: "Approve the plan?",
      options: ["approve", "reject"],
      recommendation: "approve",
      asked_at: at(-120),
      shown_at: NOW,
      needs: "human",
      rule: "assisted.checkpoint",
    });
    expect(items[1]).toMatchObject({
      id: "q-0000000b",
      kind: "procedural",
      bolt: BOLT_B,
      stage: "implement",
      question: "Resume after the red gate?",
      options: ["resume", "stop"],
      recommendation: "resume",
      asked_at: at(-60),
      shown_at: NOW,
      needs: "coordinator",
      rule: "assisted.procedural",
    });
    expect(items[2]).toMatchObject({ id: "q-0000000c", shown_at: at(-20) });
    expect(eventsOfType(root, "shown")).toEqual([
      shownLine("q-0000000c", at(-20)),
      shownLine("q-0000000a", NOW),
      shownLine("q-0000000b", NOW),
    ]);
  });

  it("refuses inbox and answer under the worker role", async () => {
    const root = makeQuestionsRoot();
    writeLog(root, [questionLine({ id: "q-0000000a" })]);
    const before = rawLog(root);

    const inbox = await run(root, ["inbox", "--intent", INTENT, "--json"], {
      env: { PATH: process.env["PATH"], AIDLC_ROLE: "worker" },
    });
    const answer = await run(
      root,
      [
        "answer",
        "q-0000000a",
        "--intent",
        INTENT,
        "--option",
        "approve",
        "--approved-by",
        HUMAN,
      ],
      { env: { PATH: process.env["PATH"], AIDLC_ROLE: "worker" } },
    );

    expect(inbox.exitCode).toBe(3);
    expect(answer.exitCode).toBe(3);
    expect(rawLog(root)).toBe(before);
  });
});

describe("inbox wait", () => {
  it("returns within 5 s with a question appended while it waits", async () => {
    const root = makeQuestionsRoot();
    const waiting = run(
      root,
      [
        "inbox",
        "--intent",
        INTENT,
        "--wait",
        "--timeout-ms",
        "20000",
        "--json",
      ],
      { now: "clock" },
    );
    waiting.catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 400));

    const appendedAt = Date.now();
    const asked = parseJson(
      await run(root, askArgs(["--json"]), { now: "clock" }),
    );
    const result = await waiting;
    const elapsed = Date.now() - appendedAt;

    const items = listed(result);
    expect(elapsed).toBeLessThan(5000);
    const item = items.find((entry) => entry["id"] === asked["id"]);
    expect(item).toBeDefined();
    const lag =
      Date.parse(String(item?.["shown_at"])) -
      Date.parse(String(item?.["asked_at"]));
    expect(lag).toBeGreaterThanOrEqual(0);
    expect(lag).toBeLessThan(60_000);
  }, 30_000);

  it("exits 0 with an empty list on timeout without a question", async () => {
    const root = makeQuestionsRoot();
    writeLog(root, [
      questionLine({ id: "q-0000000a" }),
      shownLine("q-0000000a", NOW),
    ]);
    const started = Date.now();

    const result = await run(
      root,
      ["inbox", "--intent", INTENT, "--wait", "--timeout-ms", "1500", "--json"],
      { now: "clock" },
    );

    const elapsed = Date.now() - started;
    expect(listed(result)).toEqual([]);
    expect(elapsed).toBeGreaterThanOrEqual(1400);
    expect(elapsed).toBeLessThan(10_000);
  }, 30_000);

  it("returns within 5 s with a question imported from Orca after heartbeat batches", async () => {
    const root = makeQuestionsRoot();
    const body = questionBody({ id: "q-0a1b2c3d" });
    const orca = makeFakeOrca([
      {
        match: ["orchestration", "check"],
        has: ["--wait"],
        lacks: ["--ack"],
        times: 1,
        delayMs: 300,
        stdout: batch("delivery_hb", [
          orcaMessage("msg_hb", "heartbeat", "alive"),
        ]),
      },
      {
        match: ["orchestration", "check"],
        has: ["--wait"],
        lacks: ["--ack"],
        delayMs: 300,
        stdout: batch("delivery_q", [
          orcaMessage("msg_q1", "question", JSON.stringify(body)),
        ]),
      },
      ...coordinatorRules(),
    ]);
    const started = Date.now();

    const result = await run(
      root,
      [
        "inbox",
        "--intent",
        INTENT,
        "--wait",
        "--timeout-ms",
        "20000",
        "--json",
      ],
      { env: coordinatorOrcaEnv(orca), now: "clock" },
    );

    const elapsed = Date.now() - started;
    expect(elapsed).toBeLessThan(5000);
    expect(listed(result).map((item) => item["id"])).toContain("q-0a1b2c3d");
    const acks = orca
      .calls()
      .filter(
        (argv) =>
          isCall(argv, "orchestration", "check") && argv.includes("--ack"),
      );
    const acked = acks.map((argv) => argv[argv.indexOf("--ack") + 1]);
    expect(acked).toContain("delivery_hb");
    expect(acked).toContain("delivery_q");
  }, 30_000);
});

describe("inbox and the bolt state", () => {
  it("lists a question of an aborted bolt with bolt_status aborted and skips its delivery", async () => {
    const root = makeQuestionsRoot();
    const worktree = join(makeTempDir("aidlc-aborted-"), "bolt-worktree");
    writeLog(root, [
      questionLine({
        id: "q-0000000a",
        source: {
          backend: "orca",
          message_id: "msg_q1",
          terminal: "term_worker-1",
          run: "run_0f1e2d3c4b5a",
        },
      }),
    ]);
    writeRunState(root, [
      runningEntry({ status: "aborted", ended: at(-10), worktree }),
    ]);
    writeState(root, { ...hookState({ phase: "aborted" }), bolt: BOLT }, BOLT);
    writeState(
      worktree,
      { ...hookState({ phase: "aborted" }), bolt: BOLT },
      BOLT,
    );
    const orca = makeFakeOrca(coordinatorRules());

    const items = listed(
      await run(root, ["inbox", "--intent", INTENT, "--json"]),
    );
    expect(items[0]).toMatchObject({
      id: "q-0000000a",
      bolt_status: "aborted",
    });

    await run(
      root,
      [
        "answer",
        "q-0000000a",
        "--intent",
        INTENT,
        "--option",
        "approve",
        "--approved-by",
        HUMAN,
      ],
      { env: coordinatorOrcaEnv(orca) },
    );

    expect(eventsOfType(root, "answered")).toHaveLength(1);
    const deliveries = eventsOfType(root, "delivery");
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]).toMatchObject({ id: "q-0000000a", status: "failed" });
    expect(String(deliveries[0]?.["error"])).toContain("bolt aborted");
    expect(
      orca.calls().filter((argv) => isCall(argv, "orchestration", "reply")),
    ).toEqual([]);
  });

  it("records the answer of a question without a run record and lists it as undelivered", async () => {
    const root = makeQuestionsRoot();
    writeLog(root, [
      questionLine({
        id: "q-0000000a",
        source: {
          backend: "orca",
          message_id: "msg_q1",
          terminal: "term_worker-1",
          run: "run_0f1e2d3c4b5a",
        },
      }),
    ]);
    const orca = makeFakeOrca(coordinatorRules());

    await run(
      root,
      [
        "answer",
        "q-0000000a",
        "--intent",
        INTENT,
        "--option",
        "approve",
        "--approved-by",
        HUMAN,
      ],
      { env: coordinatorOrcaEnv(orca) },
    );

    expect(eventsOfType(root, "answered")).toHaveLength(1);
    const deliveries = eventsOfType(root, "delivery");
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]).toMatchObject({ id: "q-0000000a", status: "failed" });
    expect(String(deliveries[0]?.["error"])).toContain("no run record");
    expect(
      orca.calls().filter((argv) => isCall(argv, "orchestration", "reply")),
    ).toEqual([]);
    const undelivered = listed(
      await run(root, ["inbox", "--intent", INTENT, "--undelivered", "--json"]),
    );
    expect(undelivered.map((item) => item["id"])).toEqual(["q-0000000a"]);
  });
});

describe("inbox from a bolt work tree", () => {
  it("resolves the coordinator work tree from git worktree list and the intent and gives the same output", async () => {
    const coordinator = makeQuestionsRepo();
    gitSync(coordinator, "checkout", "-q", "-b", "feature/demo");
    writeFiles(coordinator, {
      [`memory-bank/intents/${INTENT}/requirements.md`]: requirementsText([
        "git:",
        "  topic_branch: feature/demo",
        "  base_branch: main",
        `  topic_worktree: ${coordinator}`,
      ]),
    });
    gitSync(coordinator, "add", "-A");
    gitSync(coordinator, "commit", "-q", "-m", "topic");
    const bolt = addWorktree(coordinator, "feature/demo--unit-a-plan");
    writeLog(coordinator, [
      questionLine({ id: "q-0000000a", asked_at: at(-60) }),
      questionLine({ id: "q-0000000b", asked_at: at(-30), bolt: BOLT_B }),
    ]);

    const fromBolt = await run(bolt, ["inbox", "--intent", INTENT, "--json"], {
      cwd: bolt,
    });
    const fromCoordinator = await run(coordinator, [
      "inbox",
      "--intent",
      INTENT,
      "--json",
    ]);

    const boltItems = listed(fromBolt);
    expect(boltItems.map((item) => item["id"])).toEqual([
      "q-0000000a",
      "q-0000000b",
    ]);
    expect(boltItems).toEqual(listed(fromCoordinator));
    expect(
      eventsOfType(coordinator, "shown").map((event) => event["id"]),
    ).toEqual(["q-0000000a", "q-0000000b"]);
    expect(existsSync(eventsFile(bolt))).toBe(false);
  });
});

describe("many pending questions", () => {
  it("lists 50 pending questions and groups the human-readable output by bolt", async () => {
    const root = makeQuestionsRoot();
    const bolts = [BOLT, BOLT_B, BOLT_C];
    const records: Json[] = Array.from({ length: 50 }, (_, index) =>
      questionLine({
        id: `q-${(0x10000000 + index).toString(16)}`,
        bolt: bolts[index % 3] ?? BOLT,
        asked_at: at(index - 100),
        question: `Question number ${String(index)}?`,
      }),
    );
    writeLog(root, records);
    const ids = records.map((record) => String(record["id"]));

    const items = listed(
      await run(root, ["inbox", "--intent", INTENT, "--json"]),
    );
    expect(items.map((item) => item["id"])).toEqual(ids);

    const text = await run(root, ["inbox", "--intent", INTENT]);
    expect(text.exitCode, text.stderr).toBe(0);
    const positions = ids.map((id) => ({
      id,
      position: text.stdout.indexOf(id),
    }));
    for (const entry of positions) {
      expect(entry.position, entry.id).toBeGreaterThanOrEqual(0);
    }
    const sequence = [...positions]
      .sort((left, right) => left.position - right.position)
      .map(
        (entry) =>
          records.find((record) => record["id"] === entry.id)?.["bolt"],
      );
    const blocks = sequence.filter(
      (bolt, index) => index === 0 || bolt !== sequence[index - 1],
    );
    expect(blocks).toHaveLength(3);
    expect(new Set(blocks).size).toBe(3);
    for (const bolt of bolts) {
      expect(text.stdout).toContain(bolt);
    }
  });

  it("imports a hook escalation line once as a question without a kind that needs the human", async () => {
    const root = makeQuestionsRoot();
    const escalation = {
      v: 1,
      kind: "escalation",
      bolt: BOLT,
      stage: "implement",
      action: "Bash",
      reason: "git push needs a human decision",
      ts: at(-30),
    };
    writeLog(root, [escalation]);

    const first = listed(
      await run(root, ["inbox", "--intent", INTENT, "--json"]),
    );
    const second = listed(
      await run(root, ["inbox", "--intent", INTENT, "--json"]),
    );

    const imported = readEvents(root).filter(
      (event) => event["type"] === "question",
    );
    expect(imported).toHaveLength(1);
    expect(imported[0]).toMatchObject({
      kind: null,
      bolt: BOLT,
      question: "Bash: git push needs a human decision",
      source: { backend: "hook" },
    });
    expect(String((imported[0]?.["source"] as Json)["event"])).toMatch(
      /^[0-9a-f]{16}$/,
    );
    expect(first.map((item) => item["id"])).toEqual([imported[0]?.["id"]]);
    expect(first[0]).toMatchObject({ kind: null, needs: "human" });
    expect(second.map((item) => item["id"])).toEqual([imported[0]?.["id"]]);
  });
});

describe("inbox in an Orca terminal", () => {
  it("lists a worker_done notice, records one orca-message line, drops heartbeats and acknowledges the batch once", async () => {
    const root = makeQuestionsRoot();
    const body = questionBody({ id: "q-0c1d2e3f" });
    const heartbeat = orcaMessage("msg_hb1", "heartbeat", "alive", {
      from_handle: WORKER_HANDLE,
      subject: "heartbeat",
      thread_id: null,
    });
    const done = orcaMessage(
      "msg_done1",
      "worker_done",
      "bolt unit-b-api-1a2b3c4d finished: succeeded",
      {
        from_handle: "term_worker-2",
        subject: "worker_done",
        thread_id: null,
        payload: JSON.stringify({
          taskId: "task_2",
          dispatchId: "ctx_2",
          outcome: "succeeded",
        }),
      },
    );
    const question = orcaMessage("msg_q7", "question", JSON.stringify(body));
    const messages = [heartbeat, done, question];
    const orca = makeFakeOrca([
      {
        match: ["orchestration", "check"],
        lacks: ["--ack"],
        times: 1,
        stdout: batch("delivery_n1", messages),
      },
      {
        match: ["orchestration", "check"],
        lacks: ["--ack"],
        stdout: ok({
          runId: RUN,
          deliveryId: "delivery_n1",
          count: messages.length,
          timedOut: false,
          replayed: true,
          messages,
        }),
      },
      ...coordinatorRules(),
    ]);

    const first = await run(root, ["inbox", "--intent", INTENT, "--json"], {
      env: coordinatorOrcaEnv(orca),
    });

    expect(first.exitCode, first.stderr).toBe(0);
    const output = JSON.parse(first.stdout) as unknown;
    expect(Array.isArray(output), first.stdout).toBe(false);
    const document = output as Json;
    const questions = document["questions"] as Json[];
    const notices = document["notices"] as Json[];
    expect(questions.map((item) => item["id"])).toEqual(["q-0c1d2e3f"]);
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({
      message_id: "msg_done1",
      type: "worker_done",
      body: "bolt unit-b-api-1a2b3c4d finished: succeeded",
    });
    expect(first.stdout).not.toContain("msg_hb1");
    const records = eventsOfType(root, "orca-message");
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      v: 1,
      type: "orca-message",
      message_id: "msg_done1",
      msg_type: "worker_done",
    });
    expect(rawLog(root)).not.toContain("msg_hb1");
    expect(eventsOfType(root, "question").map((event) => event["id"])).toEqual([
      "q-0c1d2e3f",
    ]);
    const calls = orca.calls();
    const check = calls.findIndex(
      (argv) =>
        isCall(argv, "orchestration", "check") && !argv.includes("--ack"),
    );
    const acks = calls
      .map((argv, index) => ({ argv, index }))
      .filter(
        ({ argv }) =>
          isCall(argv, "orchestration", "check") && argv.includes("--ack"),
      );
    expect(check).toBeGreaterThanOrEqual(0);
    expect(valueAfter(calls[check] ?? [], "--terminal")).toBe(
      COORDINATOR_HANDLE,
    );
    expect(acks).toHaveLength(1);
    expect(valueAfter(acks[0]?.argv ?? [], "--ack")).toBe("delivery_n1");
    expect(acks[0]?.index ?? -1).toBeGreaterThan(check);

    const second = await run(root, ["inbox", "--intent", INTENT, "--json"], {
      env: coordinatorOrcaEnv(orca),
    });

    expect(second.exitCode, second.stderr).toBe(0);
    expect(eventsOfType(root, "orca-message")).toHaveLength(1);
    expect(eventsOfType(root, "question")).toHaveLength(1);
    expect(rawLog(root)).not.toContain("msg_hb1");
  });
});
