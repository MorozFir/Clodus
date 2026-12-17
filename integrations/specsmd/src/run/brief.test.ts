// EN: Tests of the brief written by `aidlc-run start` (story bolt-runner-contract AC-4; interpretation I-5): bolt, worktree,
// EN: type, stories, the stages of the bolt type, escalation to the coordinator and the worker marker per backend.
// RU: Тесты задания, которое пишет `aidlc-run start` (история bolt-runner-contract AC-4; интерпретация I-5): болт, worktree,
// RU: тип, истории, стадии типа болта, эскалация координатору и признак рабочего для каждого бэкенда.
// EN: The command prefix of a subagent worker exports AIDLC_BOLT of its bolt (story run-start-admission-lock AC-3).
// RU: Префикс команд рабочего-субагента экспортирует AIDLC_BOLT его болта (история run-start-admission-lock AC-3).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { subagentCommandPrefix } from "../hook/worker-profile.js";
import { REPOSITORY_ROOT } from "../shared/test-helpers.js";
import {
  BOLT_OF_TYPE,
  BOLT_TYPES,
  briefPath,
  cleanupTempDirs,
  makeRunFixture,
  startBolt,
  storiesOf,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

// EN: `Stage N: <name>` headings of a bolt type definition, in order.
// RU: Заголовки `Stage N: <name>` определения типа болта по порядку.
function stagesOf(type: string): string[] {
  const text = readFileSync(
    join(
      REPOSITORY_ROOT,
      ".specsmd/aidlc/templates/construction/bolt-types",
      `${type}.md`,
    ),
    "utf8",
  );
  return [...text.matchAll(/^### (Stage \d+: .+)$/gm)].map(
    (match) => match[1]?.trim() ?? "",
  );
}

function readBrief(path: unknown): string {
  expect(typeof path).toBe("string");
  expect(existsSync(String(path))).toBe(true);
  return readFileSync(String(path), "utf8");
}

describe("brief of a started run", () => {
  it("bolt-runner-contract#AC-4 the brief of every bolt type names the bolt, worktree, type, stories and the stages in order", async () => {
    for (const type of BOLT_TYPES) {
      const fixture = makeRunFixture();
      const bolt = BOLT_OF_TYPE[type];
      const result = await startBolt(fixture, bolt, "orca");
      expect(result["brief"]).toBe(briefPath(fixture.root, bolt));
      const brief = readBrief(result["brief"]);
      expect(brief, type).toContain(bolt);
      expect(brief, type).toContain(String(result["worktree"]));
      expect(brief, type).toContain(type);
      for (const story of storiesOf(bolt)) {
        expect(brief, `${type} ${story}`).toContain(story);
      }
      const stages = stagesOf(type);
      expect(stages.length, type).toBeGreaterThan(1);
      let last = -1;
      for (const stage of stages) {
        const at = brief.indexOf(stage);
        expect(at, `${type}: ${stage}`).toBeGreaterThan(last);
        last = at;
      }
    }
  });

  it("bolt-runner-contract#AC-4 the brief sends every question and out-of-profile action to the coordinator, never to a local prompt", async () => {
    const fixture = makeRunFixture();
    const result = await startBolt(
      fixture,
      BOLT_OF_TYPE["tdd-verified-construction-bolt"],
      "orca",
    );
    const brief = readBrief(result["brief"]);
    expect(brief).toMatch(/coordinator/);
    expect(brief).toMatch(/escalat/i);
    expect(brief).toMatch(/prompt/i);
    // EN: Finding f-3650b45734e6: the question rule itself, per worker backend, on one line.
    // RU: Замечание f-3650b45734e6: само правило вопросов для каждого бэкенда рабочего, в одной строке.
    const rule = /question[^\n]*coordinator[^\n]*never[^\n]*local prompt/i;
    expect(brief).toMatch(rule);
    const subagentFixture = makeRunFixture();
    const subagent = await startBolt(
      subagentFixture,
      BOLT_OF_TYPE["tdd-verified-construction-bolt"],
      "subagent",
    );
    expect(readBrief(subagent["brief"])).toMatch(rule);
  });

  it("bolt-runner-contract#AC-4 an Orca brief names the AIDLC_ROLE=worker marker and a subagent brief names agent_id and the cd prefix", async () => {
    const orcaFixture = makeRunFixture();
    const orca = await startBolt(
      orcaFixture,
      BOLT_OF_TYPE["simple-construction-bolt"],
      "orca",
    );
    expect(readBrief(orca["brief"])).toContain("AIDLC_ROLE=worker");
    const subagentFixture = makeRunFixture();
    const subagent = await startBolt(
      subagentFixture,
      BOLT_OF_TYPE["simple-construction-bolt"],
      "subagent",
    );
    const brief = readBrief(subagent["brief"]);
    expect(brief).toContain("agent_id");
    expect(brief).toContain(
      `export AIDLC_ROLE=worker AIDLC_BACKEND=subagent AIDLC_BOLT=${BOLT_OF_TYPE["simple-construction-bolt"]}; cd ${String(subagent["worktree"])} && `,
    );
  });

  it("run-start-admission-lock#AC-3 the brief of a subagent worker gives the command prefix that exports AIDLC_BOLT of its bolt next to AIDLC_ROLE and AIDLC_BACKEND", async () => {
    // EN: Arrange and act: a started subagent bolt.
    // RU: Подготовка и действие: запущенный болт субагента.
    const fixture = makeRunFixture();
    const bolt = BOLT_OF_TYPE["tdd-verified-construction-bolt"];
    const result = await startBolt(fixture, bolt, "subagent");
    const worktree = String(result["worktree"]);

    // EN: Assert: the literal prefix with AIDLC_BOLT, the same text the hook checks.
    // RU: Проверка: буквальный префикс с AIDLC_BOLT, тот же текст, который проверяет хук.
    const brief = readBrief(result["brief"]);
    const prefix = `export AIDLC_ROLE=worker AIDLC_BACKEND=subagent AIDLC_BOLT=${bolt}; cd ${worktree} && `;
    expect(brief).toContain(`    ${prefix}`);
    expect(subagentCommandPrefix(worktree, bolt)).toBe(prefix);
  });

  it("worker-completes-record-order#AC-1 the brief of a worker states that the worker completes the bolt record before the coordinator ends the run with aidlc-run finish", async () => {
    for (const backend of ["orca", "subagent"]) {
      // EN: Arrange and act: a started verified bolt on a worker backend.
      // RU: Подготовка и действие: запущенный проверяемый болт на бэкенде рабочего.
      const fixture = makeRunFixture();
      const result = await startBolt(
        fixture,
        BOLT_OF_TYPE["tdd-verified-construction-bolt"],
        backend,
      );
      // EN: Line breaks of the brief do not split a statement.
      // RU: Переносы строк задания не разрывают утверждение.
      const brief = readBrief(result["brief"]).replace(/\s+/g, " ");

      // EN: Assert: the completion of the bolt record comes first, then the coordinator ends the run with finish.
      // RU: Проверка: сначала завершение записи болта, затем координатор завершает запуск через finish.
      const completion = brief.search(
        /\bcomplete(?:s)? (?:the |your |its )?bolt record\b/i,
      );
      expect(completion, `${backend}: completion of the bolt record`).not.toBe(
        -1,
      );
      expect(
        brief.slice(completion),
        `${backend}: the coordinator ends the run with aidlc-run finish after the completion`,
      ).toMatch(/coordinator[^.]*aidlc-run finish/i);
    }
  });
});
