// EN: Notification of pending human questions by `aidlc-run inbox`: configured command, default channel, repeats,
// EN: failures, argument passing without a shell and settings validation.
// RU: Уведомление об ожидающих вопросах человеку командой `aidlc-run inbox`: настроенная команда, канал по умолчанию,
// RU: повторы, сбои, передача аргументов без оболочки и проверка настроек.
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, makeTempDir } from "../../shared/test-helpers.js";
import {
  answeredLine,
  at,
  baseEnv,
  BOLT,
  eventsOfType,
  gitOnlyBin,
  INTENT,
  listed,
  makeFakeNotify,
  makeQuestionsRoot,
  NOW,
  questionLine,
  run,
  STAGE,
  writeLog,
  type FakeNotify,
  type Json,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

function notifyBlock(
  command: readonly string[] | string,
  extra: readonly string[] = [],
): string {
  return [
    "  enabled: true",
    `  command: ${JSON.stringify(command)}`,
    ...extra.map((line) => `  ${line}`),
    "",
  ].join("\n");
}

function inbox(root: string, now = NOW, env = baseEnv()) {
  return run(root, ["inbox", "--intent", INTENT, "--json"], { now, env });
}

function rootWith(
  notify: string | null,
  records: readonly Json[],
  level: "supervised" | "autonomous" = "supervised",
): string {
  const root = makeQuestionsRoot({ level, notify });
  writeLog(root, records);
  return root;
}

function configured(
  fake: FakeNotify,
  template: readonly string[],
  extra: readonly string[] = [],
): string {
  return notifyBlock([fake.command, ...template], extra);
}

describe("configured notification command", () => {
  it("runs the command once with the placeholders replaced and appends a notified line", async () => {
    const fake = makeFakeNotify();
    const root = rootWith(
      configured(fake, [
        "AI-DLC {kind}",
        "{bolt}: {question}",
        "{id}|{stage}|{intent}",
      ]),
      [questionLine({ id: "q-0000000a" })],
    );

    const first = await inbox(root);
    const second = await inbox(root);

    expect(listed(first).map((item) => item["id"])).toEqual(["q-0000000a"]);
    expect(listed(second).map((item) => item["id"])).toEqual(["q-0000000a"]);
    expect(fake.calls()).toEqual([
      [
        "AI-DLC checkpoint",
        `${BOLT}: Approve the plan?`,
        `q-0000000a|${STAGE}|${INTENT}`,
      ],
    ]);
    const notified = eventsOfType(root, "notified");
    expect(notified).toHaveLength(1);
    expect(notified[0]).toMatchObject({
      v: 1,
      type: "notified",
      id: "q-0000000a",
      at: NOW,
      channel: "command",
      status: "ok",
    });
  });

  it("sends nothing for a question the coordinator decides at the effective level", async () => {
    const fake = makeFakeNotify();
    const root = rootWith(
      configured(fake, ["{question}"]),
      [questionLine({ id: "q-0000000a" })],
      "autonomous",
    );

    const items = listed(await inbox(root));

    expect(items[0]).toMatchObject({ id: "q-0000000a", needs: "coordinator" });
    expect(eventsOfType(root, "shown")).toHaveLength(1);
    expect(fake.calls()).toEqual([]);
    expect(eventsOfType(root, "notified")).toEqual([]);
  });
});

describe("repeated notification", () => {
  it("repeats after repeat_after_s since the last notified line", async () => {
    const fake = makeFakeNotify();
    const root = rootWith(
      configured(fake, ["{question}"], ["repeat_after_s: 60"]),
      [questionLine({ id: "q-0000000a" })],
    );

    listed(await inbox(root, at(0)));
    listed(await inbox(root, at(30)));
    expect(fake.calls()).toHaveLength(1);
    listed(await inbox(root, at(61)));
    expect(fake.calls()).toHaveLength(2);
    listed(await inbox(root, at(100)));

    expect(fake.calls()).toHaveLength(2);
    expect(eventsOfType(root, "notified").map((event) => event["at"])).toEqual([
      at(0),
      at(61),
    ]);
  });

  it("uses 1800 s as the default interval", async () => {
    const fake = makeFakeNotify();
    const root = rootWith(configured(fake, ["{question}"]), [
      questionLine({ id: "q-0000000a" }),
    ]);

    listed(await inbox(root, at(0)));
    listed(await inbox(root, at(1700)));
    expect(fake.calls()).toHaveLength(1);
    listed(await inbox(root, at(1801)));

    expect(fake.calls()).toHaveLength(2);
  });

  it("notifies only once with repeat_after_s 0", async () => {
    const fake = makeFakeNotify();
    const root = rootWith(
      configured(fake, ["{question}"], ["repeat_after_s: 0"]),
      [questionLine({ id: "q-0000000a" })],
    );

    listed(await inbox(root, at(0)));
    listed(await inbox(root, at(100_000)));

    expect(fake.calls()).toHaveLength(1);
    expect(eventsOfType(root, "notified")).toHaveLength(1);
  });

  it("sends no burst of repeats when the clock moved backwards", async () => {
    const fake = makeFakeNotify();
    const root = rootWith(
      configured(fake, ["{question}"], ["repeat_after_s: 60"]),
      [questionLine({ id: "q-0000000a" })],
    );

    listed(await inbox(root, at(0)));
    listed(await inbox(root, at(-3600)));
    listed(await inbox(root, at(-3500)));
    expect(fake.calls()).toHaveLength(1);
    listed(await inbox(root, at(61)));

    expect(fake.calls()).toHaveLength(2);
  });
});

describe("default notification channel", () => {
  it("uses notify-send from PATH without a notify block and names the channel", async () => {
    const fake = makeFakeNotify({ name: "notify-send" });
    const root = rootWith(null, [questionLine({ id: "q-0000000a" })]);

    const result = await inbox(root, NOW, baseEnv({ PATH: fake.dir }));

    expect(listed(result).map((item) => item["id"])).toEqual(["q-0000000a"]);
    expect(fake.calls()).toHaveLength(1);
    expect(fake.calls()[0]?.join(" ")).toContain("Approve the plan?");
    expect(result.stderr).not.toContain("\u0007");
    expect(eventsOfType(root, "notified")).toEqual([
      expect.objectContaining({
        id: "q-0000000a",
        channel: "notify-send",
        status: "ok",
      }),
    ]);
  });

  it("writes the terminal bell to stderr when notify-send is not on PATH", async () => {
    const root = rootWith(null, [questionLine({ id: "q-0000000a" })]);

    const result = await inbox(root, NOW, baseEnv({ PATH: gitOnlyBin() }));

    expect(listed(result).map((item) => item["id"])).toEqual(["q-0000000a"]);
    expect(result.stderr).toContain("\u0007");
    expect(eventsOfType(root, "notified")).toEqual([
      expect.objectContaining({
        id: "q-0000000a",
        channel: "bell",
        status: "ok",
      }),
    ]);
  });

  it("sends nothing and appends no line with notify enabled false", async () => {
    const fake = makeFakeNotify({ name: "notify-send" });
    const root = rootWith("  enabled: false\n", [
      questionLine({ id: "q-0000000a" }),
    ]);

    const result = await inbox(root, NOW, baseEnv({ PATH: fake.dir }));

    expect(listed(result).map((item) => item["id"])).toEqual(["q-0000000a"]);
    expect(eventsOfType(root, "shown")).toHaveLength(1);
    expect(fake.calls()).toEqual([]);
    expect(result.stderr).not.toContain("\u0007");
    expect(eventsOfType(root, "notified")).toEqual([]);
  });

  it("records a failed notify-send without falling back to the bell", async () => {
    const fake = makeFakeNotify({
      name: "notify-send",
      exitCode: 1,
      stderr: "Cannot autolaunch D-Bus without X11 $DISPLAY",
    });
    const root = rootWith(null, [questionLine({ id: "q-0000000a" })]);

    const result = await inbox(root, NOW, baseEnv({ PATH: fake.dir }));

    expect(listed(result).map((item) => item["id"])).toEqual(["q-0000000a"]);
    expect(fake.calls()).toHaveLength(1);
    expect(eventsOfType(root, "notified")).toEqual([
      expect.objectContaining({
        id: "q-0000000a",
        channel: "notify-send",
        status: "failed",
      }),
    ]);
  });
});

describe("notification failures", () => {
  it("keeps inbox output and exit 0, writes one warning and records failed for a non-zero exit", async () => {
    const fake = makeFakeNotify({ exitCode: 3, stderr: "no desktop session" });
    const root = rootWith(configured(fake, ["{question}"]), [
      questionLine({ id: "q-0000000a" }),
    ]);

    const result = await inbox(root);

    expect(result.exitCode).toBe(0);
    expect(listed(result).map((item) => item["id"])).toEqual(["q-0000000a"]);
    expect(result.stderr.trim()).not.toBe("");
    expect(result.stderr.trim().split("\n")).toHaveLength(1);
    expect(result.stderr).not.toContain("\u0007");
    const notified = eventsOfType(root, "notified");
    expect(notified).toHaveLength(1);
    expect(notified[0]).toMatchObject({
      id: "q-0000000a",
      channel: "command",
      status: "failed",
    });
    expect(notified[0]?.["error"]).toMatch(/\S/);
  });

  it("records failed with the error when the command is missing", async () => {
    const missing = join(makeTempDir("aidlc-missing-"), "no-such-notifier");
    const root = rootWith(notifyBlock([missing, "{question}"]), [
      questionLine({ id: "q-0000000a" }),
    ]);

    const result = await inbox(root);

    expect(result.exitCode).toBe(0);
    expect(listed(result).map((item) => item["id"])).toEqual(["q-0000000a"]);
    expect(result.stderr.trim().split("\n")).toHaveLength(1);
    expect(result.stderr).not.toContain("\u0007");
    const notified = eventsOfType(root, "notified");
    expect(notified[0]).toMatchObject({
      id: "q-0000000a",
      channel: "command",
      status: "failed",
    });
    expect(notified[0]?.["error"]).toMatch(/\S/);
  });

  it("stops a command that runs longer than 5 s and records failed", async () => {
    const fake = makeFakeNotify({ sleepMs: 20_000 });
    const root = rootWith(configured(fake, ["{question}"]), [
      questionLine({ id: "q-0000000a" }),
    ]);
    const started = Date.now();

    const result = await inbox(root);

    const elapsed = Date.now() - started;
    expect(result.exitCode).toBe(0);
    expect(listed(result).map((item) => item["id"])).toEqual(["q-0000000a"]);
    expect(elapsed).toBeGreaterThanOrEqual(4500);
    expect(elapsed).toBeLessThan(12_000);
    expect(result.stderr.trim().split("\n")).toHaveLength(1);
    const notified = eventsOfType(root, "notified");
    expect(notified[0]).toMatchObject({ id: "q-0000000a", status: "failed" });
    expect(notified[0]?.["error"]).toMatch(/\S/);
  }, 30_000);
});

describe("notification arguments", () => {
  it("passes a question with shell syntax as one argument without a shell and creates no file", async () => {
    const scratch = makeTempDir("aidlc-shell-");
    const victim = join(scratch, "victim");
    mkdirSync(victim);
    const marker = join(scratch, "x");
    const text = `$(touch ${marker}) ; rm -rf ${victim} ; \`touch ${marker}\``;
    const fake = makeFakeNotify();
    const root = rootWith(configured(fake, ["AI-DLC {kind}", "{question}"]), [
      questionLine({ id: "q-0000000a", question: text }),
    ]);

    const result = await inbox(root);

    expect(result.exitCode, result.stderr).toBe(0);
    expect(fake.calls()).toEqual([["AI-DLC checkpoint", text]]);
    expect(existsSync(marker)).toBe(false);
    expect(existsSync(victim)).toBe(true);
  });

  it("property: the question text arrives as exactly one argument", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc
          .string({ unit: "grapheme", minLength: 0, maxLength: 80 })
          .filter((value) => !value.includes("\u0000")),
        async (body) => {
          const text = `Q ${body}`;
          const fake = makeFakeNotify();
          const root = rootWith(configured(fake, ["{question}"]), [
            questionLine({ id: "q-0000000a", question: text }),
          ]);
          const result = await inbox(root);
          expect(result.exitCode, result.stderr).toBe(0);
          expect(fake.calls()).toEqual([[text]]);
          rmSync(root, { recursive: true, force: true });
        },
      ),
      { numRuns: 8, includeErrorInReport: true },
    );
  }, 120_000);
});

describe("notify settings validation", () => {
  it("exits 5 naming notify.command for an invalid command or an unknown placeholder", async () => {
    const cases: { label: string; block: string }[] = [
      { label: "empty list", block: notifyBlock([]) },
      {
        label: "string instead of list",
        block: notifyBlock("notify-send {question}"),
      },
      {
        label: "non-string element",
        block: '  enabled: true\n  command: ["notify-send", 42]\n',
      },
      { label: "empty program", block: notifyBlock(["", "{question}"]) },
      {
        label: "unknown placeholder",
        block: notifyBlock(["notify-send", "{user}: {question}"]),
      },
    ];
    for (const item of cases) {
      const root = rootWith(item.block, [questionLine({ id: "q-0000000a" })]);
      const result = await inbox(root);
      expect(result.exitCode, item.label).toBe(5);
      expect(result.stderr, item.label).toContain("notify.command");
    }
  });
});

describe("notification volume and timing", () => {
  it("sends at most 5 notifications per call and one summary of the rest", async () => {
    const fake = makeFakeNotify();
    const records = Array.from({ length: 7 }, (_, index) =>
      questionLine({
        id: `q-0000010${String(index)}`,
        asked_at: at(index - 100),
        question: `Question ${String(index)}?`,
      }),
    );
    const root = rootWith(configured(fake, ["{question}"]), records);

    const result = await inbox(root);

    expect(listed(result)).toHaveLength(7);
    const calls = fake.calls().map((argv) => argv.join(" "));
    expect(calls).toHaveLength(6);
    expect(calls.slice(0, 5)).toEqual([
      "Question 0?",
      "Question 1?",
      "Question 2?",
      "Question 3?",
      "Question 4?",
    ]);
    expect(calls[5]).toContain("2 more pending");
  });

  it("does not notify a question answered before it was shown", async () => {
    const fake = makeFakeNotify();
    const root = rootWith(configured(fake, ["{question}"]), [
      questionLine({ id: "q-0000000a", question: "Still open?" }),
      questionLine({ id: "q-0000000b", question: "Already settled?" }),
      answeredLine("q-0000000b", at(-1)),
    ]);

    const result = await inbox(root);

    expect(listed(result).map((item) => item["id"])).toEqual(["q-0000000a"]);
    expect(fake.calls()).toEqual([["Still open?"]]);
    expect(eventsOfType(root, "notified").map((event) => event["id"])).toEqual([
      "q-0000000a",
    ]);
  });
});
