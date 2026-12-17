// EN: End to end from the question commands to the metric report: `aidlc-run ask`, `inbox` and `answer` append the
// EN: question events, `aidlc-metrics intent` reports their latency.
// RU: Сквозной путь от команд вопросов до отчета метрик: `aidlc-run ask`, `inbox` и `answer` дописывают события
// RU: вопросов, `aidlc-metrics intent` сообщает их задержку.
import { afterEach, describe, expect, it } from "vitest";
import {
  askArgs,
  at,
  HUMAN,
  INTENT,
  listed,
  makeQuestionsRepo,
  parseJson,
  run,
} from "../../run/questions/test-helpers.js";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import { okValue, runJson } from "../test-helpers.js";
import type { LatencySummary } from "../types.js";

afterEach(cleanupTempDirs);

describe("question events end to end", () => {
  it("ask, inbox and answer through aidlc-run give question latency in aidlc-metrics intent", async () => {
    // EN: Asked at +0 s, listed by the inbox at +30 s, answered at +90 s; a second question is asked and shown only.
    // RU: Задан в +0 с, показан inbox в +30 с, отвечен в +90 с; второй вопрос только задан и показан.
    const root = makeQuestionsRepo();
    const asked = parseJson(
      await run(root, askArgs(["--json"]), { now: at(0) }),
    );
    const id = String(asked["id"]);
    const shown = listed(
      await run(root, ["inbox", "--intent", INTENT, "--json"], {
        now: at(30),
      }),
    );
    expect(shown.map((item) => item["id"])).toEqual([id]);
    parseJson(
      await run(
        root,
        [
          "answer",
          id,
          "--intent",
          INTENT,
          "--option",
          "approve",
          "--approved-by",
          HUMAN,
        ],
        { now: at(90) },
      ),
    );
    const open = parseJson(
      await run(root, askArgs(["--kind", "procedural", "--json"]), {
        now: at(100),
      }),
    );
    listed(
      await run(root, ["inbox", "--intent", INTENT, "--json"], {
        now: at(110),
      }),
    );
    expect(open["id"]).not.toBe(id);

    const set = await runJson(root, ["intent", INTENT]);

    expect(okValue(set.metrics, "questions.count_by_kind")).toEqual({
      checkpoint: 1,
      procedural: 1,
    });
    expect(okValue(set.metrics, "questions.pending")).toBe(1);
    expect(
      okValue(set.metrics, "questions.latency_shown_s") as LatencySummary,
    ).toEqual({ p50: 30, max: 30 });
    expect(
      okValue(set.metrics, "questions.latency_answered_s") as LatencySummary,
    ).toEqual({ p50: 90, max: 90 });
    expect(okValue(set.metrics, "questions.worker_idle_s")).toBe(90);
    expect(okValue(set.metrics, "questions.skipped_lines")).toBe(0);
  });
});
