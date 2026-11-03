// EN: Story guard-high-findings-fix, criteria AC-2 and AC-3 (finding f-4964e6c868b2): in a bolt worktree the coordinator
// EN: root of the question commands comes only from the trusted topic. When the trusted topic cannot be resolved
// EN: (`fail-closed`) the resolution fails with the reason and never falls back to the bolt worktree, whose files the
// EN: worker can write; a trusted topic gives its topic worktree.
// RU: История guard-high-findings-fix, критерии AC-2 и AC-3 (замечание f-4964e6c868b2): в рабочем дереве болта корень
// RU: координатора команд вопросов берется только из доверенной темы. Если доверенную тему нельзя определить
// RU: (`fail-closed`), разрешение завершается ошибкой с причиной и никогда не переходит к рабочему дереву болта, файлы
// RU: которого может писать рабочий; доверенная тема дает свое тематическое рабочее дерево.
import { existsSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { resolveTrustedLevel } from "../../autonomy/trusted-root.js";
import { makeState } from "../../gate/loop/test-helpers.js";
import { AidlcError } from "../../shared/errors.js";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  addWorktree,
  askArgs,
  BOLT,
  eventsFile,
  HUMAN,
  INTENT,
  makeQuestionsRepo,
  questionLine,
  rawLog,
  requirementsText,
  run,
  writeLog,
} from "./test-helpers.js";
import { resolveCoordinatorRoot } from "./worktrees.js";

afterEach(cleanupTempDirs);

const REQUIREMENTS = `memory-bank/intents/${INTENT}/requirements.md`;
const BOLT_MD = `memory-bank/bolts/${BOLT}/bolt.md`;
const STATE = `memory-bank/bolts/${BOLT}/verification/state.json`;

// EN: Gate state of the bolt worktree: a valid one at the topic commit, none, or one whose base commit does not exist.
// RU: Состояние ворот рабочего дерева болта: корректное на коммите темы, отсутствующее или с несуществующим базовым
// RU: коммитом.
type StateKind = "valid" | "missing" | "unknown-commit";

interface BoltOptions {
  // EN: `git.topic_branch` of `requirements.md` at the base commit.
  // RU: `git.topic_branch` в `requirements.md` на базовом коммите.
  readonly topicBranch?: string;
  // EN: `git.topic_worktree` of `requirements.md` at the base commit, from the topic work tree path.
  // RU: `git.topic_worktree` в `requirements.md` на базовом коммите, по пути тематического рабочего дерева.
  readonly topicWorktree?: (topic: string) => string;
  readonly state?: StateKind;
  // EN: Detaches `HEAD` of the bolt worktree, so its kind cannot be read.
  // RU: Отсоединяет `HEAD` рабочего дерева болта, так что его вид нельзя прочитать.
  readonly detached?: boolean;
}

interface BoltFixture {
  // EN: Topic work tree (real path), checked out on `main`.
  // RU: Тематическое рабочее дерево (реальный путь) на ветке `main`.
  readonly topic: string;
  // EN: Bolt worktree (real path) on `bolt/<BOLT>`.
  // RU: Рабочее дерево болта (реальный путь) на ветке `bolt/<BOLT>`.
  readonly worktree: string;
}

/**
 * EN: Coordinator repository on `main` whose intent names the topic branch and topic worktree, a bolt attached to the
 * EN: intent, and a linked bolt worktree on `bolt/<BOLT>` with the requested gate state.
 * RU: Репозиторий координатора на `main`, чье намерение называет тематическую ветку и тематическое рабочее дерево, болт,
 * RU: привязанный к намерению, и связанное рабочее дерево болта на `bolt/<BOLT>` с заданным состоянием ворот.
 */
function boltFixture(options: BoltOptions = {}): BoltFixture {
  const topic = realpathSync(makeQuestionsRepo());
  writeFiles(topic, {
    [REQUIREMENTS]: requirementsText([
      "git:",
      `  topic_branch: ${options.topicBranch ?? "main"}`,
      "  base_branch: dev",
      `  topic_worktree: ${(options.topicWorktree ?? ((path: string) => path))(topic)}`,
    ]),
    [BOLT_MD]: `---\nid: ${BOLT}\nunit: unit-a\nintent: ${INTENT}\nstatus: in-progress\ntype: tdd-verified-construction-bolt\n---\n\n# Bolt\n`,
  });
  gitSync(topic, "add", "-A");
  gitSync(topic, "commit", "-q", "-m", "attach the bolt to the intent");
  const base = gitSync(topic, "rev-parse", "HEAD");
  const worktree = realpathSync(addWorktree(topic, `bolt/${BOLT}`));
  const state = options.state ?? "valid";
  if (state !== "missing") {
    writeFiles(worktree, {
      [STATE]: `${JSON.stringify(
        makeState({
          bolt: BOLT,
          base_commit: state === "valid" ? base : "f".repeat(40),
        }),
        null,
        2,
      )}\n`,
    });
  }
  if (options.detached === true) {
    gitSync(worktree, "checkout", "-q", "--detach");
  }
  return { topic, worktree };
}

// EN: Bolt worktrees whose trusted topic cannot be resolved, one per source that fails closed.
// RU: Рабочие деревья болта, чью доверенную тему нельзя определить, по одному на каждый источник отказа.
const FAIL_CLOSED: readonly (readonly [string, BoltOptions])[] = [
  ["the gate state is missing", { state: "missing" }],
  ["the base commit is not in the repository", { state: "unknown-commit" }],
  ["the topic branch cannot be read", { topicBranch: "feature/missing" }],
  ["HEAD of the bolt worktree is detached", { detached: true }],
];

// EN: The fail-closed reason of `resolveTrustedLevel` for `worktree`; the fixture must fail closed.
// RU: Причина отказа `resolveTrustedLevel` для `worktree`; фикстура обязана давать отказ.
async function failClosedReason(worktree: string): Promise<string> {
  const trusted = await resolveTrustedLevel(worktree, INTENT);
  expect(trusted.status, JSON.stringify(trusted)).toBe("fail-closed");
  return trusted.status === "fail-closed" ? trusted.reason : "";
}

// EN: Outcome of `resolveCoordinatorRoot`: the returned path or the thrown error.
// RU: Исход `resolveCoordinatorRoot`: возвращенный путь или брошенная ошибка.
async function outcomeOf(
  worktree: string,
): Promise<{ root: string } | { error: unknown }> {
  try {
    return { root: await resolveCoordinatorRoot(worktree, INTENT) };
  } catch (error) {
    return { error };
  }
}

describe("guard-high-findings-fix#AC-2: a bolt worktree whose trusted topic fails closed", () => {
  it("f-4964e6c868b2 throws with the fail-closed reason in a bolt worktree whose topic cannot be resolved", async () => {
    // EN: Arrange: one bolt worktree per fail-closed source, and the reason each one fails closed with.
    // RU: Подготовка: по одному рабочему дереву болта на источник отказа и причина отказа каждого.
    const cases: { name: string; worktree: string; reason: string }[] = [];
    for (const [name, options] of FAIL_CLOSED) {
      const fx = boltFixture(options);
      cases.push({
        name,
        worktree: fx.worktree,
        reason: await failClosedReason(fx.worktree),
      });
    }

    // EN: Act.
    // RU: Действие.
    const outcomes = await Promise.all(
      cases.map(async (item) => ({
        ...item,
        outcome: await outcomeOf(item.worktree),
      })),
    );

    // EN: Assert: no path is returned (least of all the bolt worktree); the error is an AidlcError naming the reason.
    // RU: Проверка: путь не возвращается (тем более рабочее дерево болта); ошибка - AidlcError с причиной.
    for (const { name, reason, outcome } of outcomes) {
      expect(outcome, name).not.toHaveProperty("root");
      const error = "error" in outcome ? outcome.error : null;
      expect(error, name).toBeInstanceOf(AidlcError);
      expect(error instanceof Error ? error.message : "", name).toContain(
        reason,
      );
    }
  });

  it("f-4964e6c868b2 aidlc-run ask and answer in a bolt worktree whose topic cannot be resolved fail with the reason and leave the bolt worktree log unchanged", async () => {
    // EN: Arrange: a bolt worktree without gate state; the worker wrote a pending question into its own log copy.
    // RU: Подготовка: рабочее дерево болта без состояния ворот; рабочий записал ожидающий вопрос в свою копию журнала.
    const asked = boltFixture({ state: "missing" });
    const askReason = await failClosedReason(asked.worktree);
    const answered = boltFixture({ state: "missing" });
    const answerReason = await failClosedReason(answered.worktree);
    writeLog(answered.worktree, [questionLine({ id: "q-0000000a" })]);
    const before = rawLog(answered.worktree);

    // EN: Act: a coordinator session runs ask and answer with the bolt worktree as its root.
    // RU: Действие: сессия координатора выполняет ask и answer с рабочим деревом болта в качестве корня.
    const ask = await run(asked.worktree, askArgs(["--json"]));
    const answer = await run(answered.worktree, [
      "answer",
      "q-0000000a",
      "--intent",
      INTENT,
      "--option",
      "approve",
      "--approved-by",
      HUMAN,
    ]);

    // EN: Assert: both fail naming the reason; neither the bolt worktree nor the topic log is written.
    // RU: Проверка: обе команды завершаются ошибкой с причиной; ни журнал рабочего дерева болта, ни журнал темы не
    // RU: записываются.
    expect(ask.exitCode, ask.stdout).not.toBe(0);
    expect(ask.stderr).toContain(askReason);
    expect(existsSync(eventsFile(asked.worktree))).toBe(false);
    expect(existsSync(eventsFile(asked.topic))).toBe(false);
    expect(answer.exitCode, answer.stdout).not.toBe(0);
    expect(answer.stderr).toContain(answerReason);
    expect(rawLog(answered.worktree)).toBe(before);
    expect(existsSync(eventsFile(answered.topic))).toBe(false);
  });
});

describe("guard-high-findings-fix#AC-3: a bolt worktree whose topic is trusted", () => {
  it("f-4964e6c868b2 returns the topic worktree in a bolt worktree whose topic is trusted", async () => {
    // EN: Arrange: a trusted topic with its topic worktree checked out on the topic branch, and a trusted topic read
    // EN: from the topic branch alone because the named topic worktree does not exist.
    // RU: Подготовка: доверенная тема с тематическим рабочим деревом на тематической ветке и доверенная тема,
    // RU: прочитанная только из тематической ветки, потому что названного тематического рабочего дерева нет.
    const withTopic = boltFixture();
    const branchOnly = boltFixture({
      topicWorktree: (topic) => join(topic, "removed-topic-worktree"),
    });
    for (const fx of [withTopic, branchOnly]) {
      const trusted = await resolveTrustedLevel(fx.worktree, INTENT);
      expect(trusted.status, JSON.stringify(trusted)).toBe("trusted");
    }

    // EN: Act.
    // RU: Действие.
    const resolved = await outcomeOf(withTopic.worktree);
    const fromBranch = await outcomeOf(branchOnly.worktree);

    // EN: Assert: the topic worktree is returned unchanged; with no topic worktree to name, the bolt worktree is never
    // EN: returned in its place.
    // RU: Проверка: тематическое рабочее дерево возвращается без изменений; если назвать тематическое рабочее дерево
    // RU: нельзя, рабочее дерево болта никогда не возвращается вместо него.
    expect(resolved).toEqual({ root: withTopic.topic });
    expect(fromBranch).not.toEqual({ root: branchOnly.worktree });
    expect(fromBranch).not.toHaveProperty("root");
    expect("error" in fromBranch ? fromBranch.error : null).toBeInstanceOf(
      AidlcError,
    );
  });
});
