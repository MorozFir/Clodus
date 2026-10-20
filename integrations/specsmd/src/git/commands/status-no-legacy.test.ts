// EN: Tests of story legacy-path-removal (AC-4, EC-4): the result of `aidlc-git status` has no `legacy` field of an
// EN: intent and no state `legacy`; the sources of `src/git` outside the tests hold no "legacy bolt" text and the
// EN: result types of `status` no `legacy` member (the type check itself is the typecheck step of the green gate);
// EN: `status` without `--intent` refuses the whole run with exit 3 naming an unconverted intent and reports no intent.
// RU: Тесты истории legacy-path-removal (AC-4, EC-4): результат `aidlc-git status` не содержит поля `legacy` интента и
// RU: состояния `legacy`; исходники `src/git` вне тестов не содержат текста "legacy bolt", а типы результата `status` -
// RU: члена `legacy` (сама проверка типов - шаг typecheck зеленых ворот); `status` без `--intent` отклоняет весь запуск
// RU: с кодом 3, называя непреобразованный интент, и не сообщает ни одного интента.
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, writeFiles } from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  PLANNED_BOLT,
  commitAll,
  commitSessionBolt,
  intentRequirementsMd,
  makeTopicEnv,
  parseSingleJson,
  runGitCli,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const GIT_SOURCES = join(dirname(fileURLToPath(import.meta.url)), "..");
const OTHER_INTENT = "beta-9f8e7d6c";
const OTHER_REQUIREMENTS = `memory-bank/intents/${OTHER_INTENT}/requirements.md`;
const OTHER_INSTRUCTION = `intent ${OTHER_INTENT} has no git block of schema aidlc-git-state/v2; convert its git block to schema aidlc-git-state/v2`;

// EN: Production sources of `src/git`: every `.ts` file except tests and test helpers.
// RU: Исходники `src/git`: каждый файл `.ts`, кроме тестов и вспомогательных файлов тестов.
function productionSources(directory: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      found.push(...productionSources(path));
    } else if (
      entry.name.endsWith(".ts") &&
      !entry.name.endsWith(".test.ts") &&
      entry.name !== "test-helpers.ts"
    ) {
      found.push(path);
    }
  }
  return found.sort();
}

describe("status reports no legacy entries", () => {
  it("legacy-path-removal#AC-4 the status result of converted intents has no legacy field of an intent and no bolt or topic in state legacy", async () => {
    const env = makeTopicEnv();
    await commitSessionBolt(env, PLANNED_BOLT);
    writeFiles(env.repo, {
      [OTHER_REQUIREMENTS]: intentRequirementsMd(
        {
          schema: "aidlc-git-state/v2",
          topic_branch: null,
          target_branch: "dev",
          topic_worktree: null,
        },
        OTHER_INTENT,
      ),
    });
    commitAll(env.repo, "docs(memory-bank): record a finished intent");
    const run = await runGitCli(env.repo, ["status", "--json"], {}, env.deps);
    expect(run.code, run.err).toBe(0);
    const intents = (
      parseSingleJson(run.out)["result"] as {
        intents: Record<string, unknown>[];
      }
    ).intents;
    expect(intents.map((intent) => intent["intent"])).toEqual([
      INTENT_ID,
      OTHER_INTENT,
    ]);
    for (const intent of intents) {
      expect(Object.keys(intent)).not.toContain("legacy");
    }
    expect(run.out).not.toContain('"legacy"');
    const text = await runGitCli(env.repo, ["status"], {}, env.deps);
    expect(text.code, text.err).toBe(0);
    expect(text.out).not.toContain("legacy");
  });

  it('legacy-path-removal#AC-4 no production source of src/git holds the text "legacy bolt"', () => {
    const hits: string[] = [];
    for (const file of productionSources(GIT_SOURCES)) {
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, index) => {
          if (line.includes("legacy bolt")) {
            hits.push(`${relative(GIT_SOURCES, file)}:${String(index + 1)}`);
          }
        });
    }
    expect(hits).toEqual([]);
  });

  it("legacy-path-removal#AC-4 the result types of status have no legacy state value and no legacy field of IntentEntry", () => {
    const source = readFileSync(
      join(GIT_SOURCES, "commands", "status.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/["']legacy["']/);
    const entry = /interface IntentEntry\s*\{([^}]*)\}/.exec(source)?.[1];
    expect(entry).toBeDefined();
    expect(entry).not.toMatch(/\blegacy\b/);
  });
});

describe("status without --intent and an unconverted intent", () => {
  it("legacy-path-removal#EC-4 status without --intent exits 3 naming the intent without a git block and reports no other intent", async () => {
    const env = makeTopicEnv();
    writeFiles(env.repo, {
      [OTHER_REQUIREMENTS]: intentRequirementsMd(undefined, OTHER_INTENT),
    });
    commitAll(env.repo, "docs(memory-bank): record an unconverted intent");
    const json = await runGitCli(env.repo, ["status", "--json"], {}, env.deps);
    expect(json.code, json.err).toBe(3);
    expect(json.err).toContain(OTHER_INSTRUCTION);
    const parsed = parseSingleJson(json.out);
    expect(parsed["result"]).toBeUndefined();
    expect(json.out).not.toContain(`"intent":"${INTENT_ID}"`);
    const text = await runGitCli(env.repo, ["status"], {}, env.deps);
    expect(text.code, text.err).toBe(3);
    expect(text.out).not.toContain(`intent ${INTENT_ID}`);
  });

  it("legacy-path-removal#EC-4 status without --intent exits 3 naming an intent with a v1 block", async () => {
    const env = makeTopicEnv();
    writeFiles(env.repo, {
      [OTHER_REQUIREMENTS]: intentRequirementsMd(
        {
          topic_branch: "feature/beta",
          base_branch: "dev",
          inception_branch: null,
          operations_branch: null,
        },
        OTHER_INTENT,
      ),
    });
    commitAll(env.repo, "docs(memory-bank): record an unconverted intent");
    const run = await runGitCli(env.repo, ["status"], {}, env.deps);
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain(OTHER_INSTRUCTION);
    expect(run.out).toBe("");
  });
});
