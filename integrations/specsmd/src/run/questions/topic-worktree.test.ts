// EN: Story topic-worktree-not-bolt-worktree, criteria AC-1 and AC-2 (finding f-45c73cae0411): in a bolt worktree the
// EN: coordinator root of the question commands is never the bolt worktree or a path inside it, compared by real path.
// EN: A trusted topic worktree (or a relative `git.topic_worktree`) that resolves there makes the resolution fail with
// EN: the reason; a trusted topic worktree outside the bolt worktree is returned unchanged.
// RU: История topic-worktree-not-bolt-worktree, критерии AC-1 и AC-2 (замечание f-45c73cae0411): в рабочем дереве болта
// RU: корень координатора команд вопросов никогда не является рабочим деревом болта или путем внутри него, сравнение по
// RU: реальным путям. Доверенное тематическое рабочее дерево (или относительный `git.topic_worktree`), разрешающееся
// RU: туда, приводит к ошибке разрешения с причиной; доверенное тематическое рабочее дерево вне рабочего дерева болта
// RU: возвращается без изменений.
// EN: Story topic-level-symlink-in-bolt-worktree, criterion AC-1: `resolveTrustedLevel` itself refuses (`fail-closed`)
// EN: such a topic worktree with a reason naming the topic worktree and the bolt worktree, so `resolveCoordinatorRoot`
// EN: fails with that reason. Its own real-path comparison is still checked with a hand-built trusted result.
// RU: История topic-level-symlink-in-bolt-worktree, критерий AC-1: сам `resolveTrustedLevel` отклоняет (`fail-closed`)
// RU: такое тематическое рабочее дерево с причиной, называющей тематическое рабочее дерево и рабочее дерево болта, поэтому
// RU: `resolveCoordinatorRoot` завершается ошибкой с этой причиной. Его собственное сравнение по реальным путям
// RU: по-прежнему проверяется с вручную построенным доверенным результатом.
import { existsSync, mkdirSync, realpathSync, symlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  resolveTrustedLevel,
  type TrustedLevel,
} from "../../autonomy/trusted-root.js";
import { makeState } from "../../gate/loop/test-helpers.js";
import { AidlcError } from "../../shared/errors.js";
import {
  cleanupTempDirs,
  gitSync,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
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

// EN: Hand-built trusted results by bolt worktree path. A path absent from the map gets the real `resolveTrustedLevel`,
// EN: so every call runs the real implementation unless a test sets a result for its own bolt worktree.
// RU: Вручную построенные доверенные результаты по пути рабочего дерева болта. Путь, которого нет в таблице, получает
// RU: настоящий `resolveTrustedLevel`, поэтому каждый вызов идет в настоящую реализацию, если тест не задал результат для
// RU: своего рабочего дерева болта.
const handBuilt = vi.hoisted(() => new Map<string, TrustedLevel>());

vi.mock("../../autonomy/trusted-root.js", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../autonomy/trusted-root.js")>();
  return {
    ...actual,
    resolveTrustedLevel: (
      root: string,
      intent: string,
    ): Promise<TrustedLevel> => {
      const result = handBuilt.get(root);
      return result === undefined
        ? actual.resolveTrustedLevel(root, intent)
        : Promise.resolve(result);
    },
  };
});

afterEach(() => {
  handBuilt.clear();
});
afterEach(cleanupTempDirs);

const REQUIREMENTS = `memory-bank/intents/${INTENT}/requirements.md`;
const BOLT_MD = `memory-bank/bolts/${BOLT}/bolt.md`;
const STATE = `memory-bank/bolts/${BOLT}/verification/state.json`;
// EN: Topic branch of the fixtures whose topic worktree is a linked work tree other than the repository itself.
// RU: Тематическая ветка фикстур, чье тематическое рабочее дерево - связанное дерево, отличное от самого репозитория.
const FEATURE_TOPIC = "feature/topic";

// EN: Real paths of one fixture: the topic repository on `main`, the bolt worktree `<parent>/wt` on `bolt/<BOLT>`, and
// EN: a directory `outside` unrelated to both.
// RU: Реальные пути одной фикстуры: тематический репозиторий на `main`, рабочее дерево болта `<parent>/wt` на ветке
// RU: `bolt/<BOLT>` и каталог `outside`, не связанный с ними.
interface Paths {
  readonly topic: string;
  readonly parent: string;
  readonly worktree: string;
  readonly outside: string;
}

interface TopicOptions {
  // EN: `git.topic_branch` of `requirements.md` at the base commit; a branch other than `main` is created at that commit.
  // RU: `git.topic_branch` в `requirements.md` на базовом коммите; ветка, отличная от `main`, создается на этом коммите.
  readonly topicBranch?: string;
  // EN: `git.topic_worktree` of `requirements.md` at the base commit, written verbatim (relative or absolute).
  // RU: `git.topic_worktree` в `requirements.md` на базовом коммите, записывается как есть (относительный или
  // RU: абсолютный).
  readonly topicWorktree: (paths: Paths) => string;
  // EN: Creates directories, symlinks or work trees once the bolt worktree exists.
  // RU: Создает каталоги, символические ссылки или рабочие деревья после появления рабочего дерева болта.
  readonly prepare?: (paths: Paths) => void;
}

/**
 * EN: Coordinator repository on `main` whose intent, at the base commit, names the topic branch and `git.topic_worktree`
 * EN: as given, a bolt attached to the intent, and a linked bolt worktree on `bolt/<BOLT>` with a valid gate state.
 * RU: Репозиторий координатора на `main`, чье намерение на базовом коммите называет тематическую ветку и
 * RU: `git.topic_worktree` как задано, болт, привязанный к намерению, и связанное рабочее дерево болта на `bolt/<BOLT>`
 * RU: с корректным состоянием ворот.
 */
function topicFixture(options: TopicOptions): Paths {
  const topic = realpathSync(makeQuestionsRepo());
  const parent = realpathSync(makeTempDir("aidlc-bolt-wt-"));
  const paths: Paths = {
    topic,
    parent,
    worktree: join(parent, "wt"),
    outside: realpathSync(makeTempDir("aidlc-outside-")),
  };
  const topicBranch = options.topicBranch ?? "main";
  writeFiles(topic, {
    [REQUIREMENTS]: requirementsText([
      "git:",
      `  topic_branch: ${topicBranch}`,
      "  base_branch: dev",
      `  topic_worktree: ${options.topicWorktree(paths)}`,
    ]),
    [BOLT_MD]: `---\nid: ${BOLT}\nunit: unit-a\nintent: ${INTENT}\nstatus: in-progress\ntype: tdd-verified-construction-bolt\n---\n\n# Bolt\n`,
  });
  gitSync(topic, "add", "-A");
  gitSync(topic, "commit", "-q", "-m", "attach the bolt to the intent");
  const base = gitSync(topic, "rev-parse", "HEAD");
  if (topicBranch !== "main") {
    gitSync(topic, "branch", topicBranch, base);
  }
  gitSync(
    topic,
    "worktree",
    "add",
    "-q",
    "-b",
    `bolt/${BOLT}`,
    paths.worktree,
  );
  writeFiles(paths.worktree, {
    [STATE]: `${JSON.stringify(makeState({ bolt: BOLT, base_commit: base }), null, 2)}\n`,
  });
  options.prepare?.(paths);
  return paths;
}

// EN: Trusted result of `resolveTrustedLevel` for the bolt worktree; the fixture must be trusted and name a coordinator
// EN: root, so the test reaches the comparison in `resolveCoordinatorRoot`.
// RU: Доверенный результат `resolveTrustedLevel` для рабочего дерева болта; фикстура обязана быть доверенной и называть
// RU: корень координатора, чтобы тест дошел до сравнения в `resolveCoordinatorRoot`.
async function trustedOf(
  worktree: string,
): Promise<{ coordinatorRoot: string; source: string }> {
  const trusted = await resolveTrustedLevel(worktree, INTENT);
  expect(trusted.status, JSON.stringify(trusted)).toBe("trusted");
  if (trusted.status !== "trusted") {
    return { coordinatorRoot: "", source: "" };
  }
  expect(trusted.coordinatorRoot, JSON.stringify(trusted)).not.toBeNull();
  return {
    coordinatorRoot: trusted.coordinatorRoot ?? "",
    source: trusted.source,
  };
}

// EN: Reason of the `fail-closed` result of the real `resolveTrustedLevel` for the bolt worktree
// EN: (topic-level-symlink-in-bolt-worktree#AC-1): the topic worktree resolves by real path to the bolt worktree or
// EN: inside it, so the result is refused and the reason names the resolved topic worktree and the bolt worktree.
// RU: Причина результата `fail-closed` настоящего `resolveTrustedLevel` для рабочего дерева болта
// RU: (topic-level-symlink-in-bolt-worktree#AC-1): тематическое рабочее дерево по реальному пути совпадает с рабочим
// RU: деревом болта или лежит внутри него, поэтому результат отклоняется, а причина называет разрешенное тематическое
// RU: рабочее дерево и рабочее дерево болта.
async function refusedOf(
  name: string,
  worktree: string,
  resolved: string,
): Promise<string> {
  const result = await resolveTrustedLevel(worktree, INTENT);
  expect(result, name).toMatchObject({ status: "fail-closed" });
  const reason = result.status === "fail-closed" ? result.reason : "";
  expect(reason, name).toContain(resolved);
  expect(reason, name).toContain(worktree);
  return reason;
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

// EN: Outcome of `resolveCoordinatorRoot` when `resolveTrustedLevel` returns a hand-built trusted result that names
// EN: `topicWorktree` (absolute, lexical form kept) read from `source`; this reaches the real-path comparison of
// EN: `resolveCoordinatorRoot`, which the real trusted level no longer reaches for a topic worktree inside the bolt
// EN: worktree.
// RU: Исход `resolveCoordinatorRoot`, когда `resolveTrustedLevel` возвращает вручную построенный доверенный результат,
// RU: называющий `topicWorktree` (абсолютный, лексическая форма сохранена), прочитанный из `source`; так достигается
// RU: сравнение по реальным путям в `resolveCoordinatorRoot`, до которого настоящий доверенный уровень для
// RU: тематического рабочего дерева внутри рабочего дерева болта больше не доходит.
async function handBuiltOutcomeOf(
  worktree: string,
  topicWorktree: string,
  source: string,
): Promise<{ root: string } | { error: unknown }> {
  handBuilt.set(worktree, {
    status: "trusted",
    level: "supervised",
    source,
    coordinatorRoot: topicWorktree,
  });
  try {
    return await outcomeOf(worktree);
  } finally {
    handBuilt.delete(worktree);
  }
}

// EN: Asserts that `outcome` is the `coordinator-root` AidlcError carrying the fail-closed `reason` of the trusted
// EN: level and naming the bolt worktree, and that no path was returned.
// RU: Проверяет, что `outcome` - AidlcError `coordinator-root`, содержащая причину отказа `reason` доверенного уровня и
// RU: называющая рабочее дерево болта, и что путь не возвращен.
function expectFailedClosed(
  name: string,
  outcome: { root: string } | { error: unknown },
  expected: { worktree: string; reason: string },
): void {
  expect(outcome, name).not.toHaveProperty("root");
  const error = "error" in outcome ? outcome.error : null;
  expect(error, name).toBeInstanceOf(AidlcError);
  expect(error instanceof AidlcError ? error.code : "", name).toBe(
    "coordinator-root",
  );
  const message = error instanceof Error ? error.message : "";
  expect(message, name).toContain(expected.reason);
  expect(message, name).toContain(expected.worktree);
}

// EN: Asserts that `outcome` is the `coordinator-root` AidlcError naming the resolved path, the bolt worktree and the
// EN: trusted source, and that no path was returned.
// RU: Проверяет, что `outcome` - AidlcError `coordinator-root`, называющая разрешенный путь, рабочее дерево болта и
// RU: доверенный источник, и что путь не возвращен.
function expectRejected(
  name: string,
  outcome: { root: string } | { error: unknown },
  expected: { resolved: string; worktree: string; source: string },
): void {
  expect(outcome, name).not.toHaveProperty("root");
  const error = "error" in outcome ? outcome.error : null;
  expect(error, name).toBeInstanceOf(AidlcError);
  expect(error instanceof AidlcError ? error.code : "", name).toBe(
    "coordinator-root",
  );
  const message = error instanceof Error ? error.message : "";
  expect(message, name).toContain(expected.resolved);
  expect(message, name).toContain(expected.worktree);
  expect(message, name).toContain(expected.source);
}

// EN: One relation between the trusted topic worktree and the bolt worktree: the fixture and the path it resolves to.
// RU: Одно отношение между доверенным тематическим рабочим деревом и рабочим деревом болта: фикстура и путь, к которому
// RU: она разрешается.
interface Relation {
  readonly name: string;
  readonly options: TopicOptions;
  readonly resolved: (paths: Paths) => string;
}

// EN: Relative `git.topic_worktree` values resolved against the bolt worktree to the bolt worktree or inside it.
// RU: Относительные значения `git.topic_worktree`, разрешаемые от рабочего дерева болта в само дерево или внутрь него.
const RELATIVE_INSIDE: readonly Relation[] = [
  {
    name: "`.` is the bolt worktree",
    options: { topicWorktree: () => "." },
    resolved: (paths) => paths.worktree,
  },
  {
    name: "`memory-bank` is a directory inside the bolt worktree",
    options: { topicWorktree: () => "memory-bank" },
    resolved: (paths) => join(paths.worktree, "memory-bank"),
  },
  {
    name: "`./memory-bank/intents` is a nested directory in the bolt worktree",
    options: { topicWorktree: () => "./memory-bank/intents" },
    resolved: (paths) => join(paths.worktree, "memory-bank", "intents"),
  },
  {
    name: "`../wt` leaves and re-enters the bolt worktree",
    options: { topicWorktree: () => "../wt" },
    resolved: (paths) => paths.worktree,
  },
];

// EN: Absolute `git.topic_worktree` symlinks whose real path is the bolt worktree or a directory inside it.
// RU: Абсолютные символические ссылки `git.topic_worktree`, чей реальный путь - рабочее дерево болта или каталог внутри.
const SYMLINK_INSIDE: readonly Relation[] = [
  {
    name: "a symlink to the bolt worktree",
    options: {
      topicWorktree: (paths) => join(paths.outside, "topic-link"),
      prepare: (paths) => {
        symlinkSync(paths.worktree, join(paths.outside, "topic-link"));
      },
    },
    resolved: (paths) => paths.worktree,
  },
  {
    name: "a symlink to a directory inside the bolt worktree",
    options: {
      topicWorktree: (paths) => join(paths.outside, "topic-link"),
      prepare: (paths) => {
        symlinkSync(
          join(paths.worktree, "memory-bank"),
          join(paths.outside, "topic-link"),
        );
      },
    },
    resolved: (paths) => join(paths.worktree, "memory-bank"),
  },
  {
    name: "a path through a symlinked parent that leads into the bolt worktree",
    options: {
      topicWorktree: (paths) => join(paths.outside, "parent-link", "wt"),
      prepare: (paths) => {
        symlinkSync(paths.parent, join(paths.outside, "parent-link"));
      },
    },
    resolved: (paths) => paths.worktree,
  },
];

// EN: Trusted topic worktrees outside the bolt worktree, including siblings whose path shares the bolt worktree prefix.
// RU: Доверенные тематические рабочие деревья вне рабочего дерева болта, включая соседние, чей путь начинается с пути
// RU: рабочего дерева болта.
const OUTSIDE: readonly Relation[] = [
  {
    name: "the absolute path of the topic repository on the topic branch",
    options: { topicWorktree: (paths) => paths.topic },
    resolved: (paths) => paths.topic,
  },
  {
    name: "a sibling directory `wt-topic` sharing the bolt worktree prefix",
    options: {
      topicWorktree: (paths) => join(paths.parent, "wt-topic"),
      prepare: (paths) => {
        mkdirSync(join(paths.parent, "wt-topic"));
      },
    },
    resolved: (paths) => join(paths.parent, "wt-topic"),
  },
  {
    name: "a sibling work tree `wt-topic` checked out on the topic branch",
    options: {
      topicBranch: FEATURE_TOPIC,
      topicWorktree: (paths) => join(paths.parent, "wt-topic"),
      prepare: (paths) => {
        gitSync(
          paths.topic,
          "worktree",
          "add",
          "-q",
          join(paths.parent, "wt-topic"),
          FEATURE_TOPIC,
        );
      },
    },
    resolved: (paths) => join(paths.parent, "wt-topic"),
  },
  {
    name: "a relative `../wt-topic` that leaves the bolt worktree for its sibling",
    options: {
      topicWorktree: () => "../wt-topic",
      prepare: (paths) => {
        mkdirSync(join(paths.parent, "wt-topic"));
      },
    },
    resolved: (paths) => join(paths.parent, "wt-topic"),
  },
  {
    name: "a symlink to a directory outside the bolt worktree",
    options: {
      topicWorktree: (paths) => join(paths.parent, "wt-link"),
      prepare: (paths) => {
        mkdirSync(join(paths.outside, "topic"));
        symlinkSync(
          join(paths.outside, "topic"),
          join(paths.parent, "wt-link"),
        );
      },
    },
    resolved: (paths) => join(paths.outside, "topic"),
  },
];

// EN: One relation inside the bolt worktree once arranged: the fail-closed reason of the real trusted level, and the
// EN: absolute lexical topic worktree with its source for the hand-built trusted result.
// RU: Одно отношение внутри рабочего дерева болта после подготовки: причина отказа настоящего доверенного уровня и
// RU: абсолютное лексическое тематическое рабочее дерево с источником для вручную построенного доверенного результата.
interface RefusedCase {
  readonly name: string;
  readonly paths: Paths;
  readonly resolved: string;
  readonly reason: string;
  readonly lexical: string;
  readonly source: string;
}

// EN: Builds the fixture of every relation inside the bolt worktree and checks that the real trusted level refuses it.
// EN: The hand-built source is the topic worktree for a listed topic work tree, otherwise `<topic branch>:<file>`.
// RU: Строит фикстуру каждого отношения внутри рабочего дерева болта и проверяет, что настоящий доверенный уровень его
// RU: отклоняет. Источник для ручного результата - тематическое рабочее дерево для перечисленного тематического дерева,
// RU: иначе `<тематическая ветка>:<файл>`.
async function arrangeRefused(
  relations: readonly Relation[],
  sourceOf: (relation: Relation, paths: Paths) => string = (relation) =>
    `${relation.options.topicBranch ?? "main"}:${REQUIREMENTS}`,
): Promise<RefusedCase[]> {
  const cases: RefusedCase[] = [];
  for (const relation of relations) {
    const paths = topicFixture(relation.options);
    const resolved = relation.resolved(paths);
    const reason = await refusedOf(relation.name, paths.worktree, resolved);
    cases.push({
      name: relation.name,
      paths,
      resolved,
      reason,
      lexical: resolve(paths.worktree, relation.options.topicWorktree(paths)),
      source: sourceOf(relation, paths),
    });
  }
  return cases;
}

// EN: Act and assert of one refused case: the real path fails with the trusted reason, and the hand-built trusted result
// EN: naming the same topic worktree is rejected by the real-path comparison of `resolveCoordinatorRoot`.
// RU: Действие и проверка одного отклоненного случая: настоящий путь завершается ошибкой с причиной доверенного уровня,
// RU: а вручную построенный доверенный результат с тем же тематическим рабочим деревом отклоняется сравнением по
// RU: реальным путям в `resolveCoordinatorRoot`.
async function expectRefusedCase(item: RefusedCase): Promise<void> {
  expectFailedClosed(item.name, await outcomeOf(item.paths.worktree), {
    worktree: item.paths.worktree,
    reason: item.reason,
  });
  expectRejected(
    `${item.name} (hand-built trusted result)`,
    await handBuiltOutcomeOf(item.paths.worktree, item.lexical, item.source),
    {
      resolved: item.resolved,
      worktree: item.paths.worktree,
      source: item.source,
    },
  );
}

// EN: Builds the fixture of every relation and checks that the trusted topic names the expected path.
// RU: Строит фикстуру каждого отношения и проверяет, что доверенная тема называет ожидаемый путь.
async function arrange(relations: readonly Relation[]): Promise<
  {
    name: string;
    paths: Paths;
    resolved: string;
    source: string;
  }[]
> {
  const cases = [];
  for (const relation of relations) {
    const paths = topicFixture(relation.options);
    const resolved = relation.resolved(paths);
    const trusted = await trustedOf(paths.worktree);
    expect(trusted.coordinatorRoot, relation.name).toBe(resolved);
    cases.push({
      name: relation.name,
      paths,
      resolved,
      source: trusted.source,
    });
  }
  return cases;
}

describe("topic-worktree-not-bolt-worktree#AC-1: a trusted topic worktree that resolves to the bolt worktree or inside it", () => {
  it("f-45c73cae0411 throws when the relative topic worktree resolves to the bolt worktree or inside it", async () => {
    // EN: Arrange: one bolt worktree per relative `git.topic_worktree`; each trusted topic names a path in the bolt
    // EN: worktree because no listed topic worktree has that path.
    // RU: Подготовка: по одному рабочему дереву болта на относительный `git.topic_worktree`; каждая доверенная тема
    // RU: называет путь в рабочем дереве болта, потому что ни одно перечисленное тематическое дерево не имеет этого пути.
    // EN: The real trusted level refuses each of them (topic-level-symlink-in-bolt-worktree#AC-1).
    // RU: Настоящий доверенный уровень отклоняет каждый из них (topic-level-symlink-in-bolt-worktree#AC-1).
    const cases = await arrangeRefused(RELATIVE_INSIDE);

    // EN: Act and assert: no path is returned; the real path fails with the trusted reason naming the resolved path and
    // EN: the bolt worktree, and a hand-built trusted result naming the same path is rejected with the resolved path,
    // EN: the bolt worktree and the trusted source.
    // RU: Действие и проверка: путь не возвращается; настоящий путь завершается ошибкой с причиной доверенного уровня,
    // RU: называющей разрешенный путь и рабочее дерево болта, а вручную построенный доверенный результат с тем же путем
    // RU: отклоняется с разрешенным путем, рабочим деревом болта и доверенным источником.
    await Promise.all(cases.map(expectRefusedCase));
  });

  it("f-45c73cae0411 throws when a symlink resolves the topic worktree into the bolt worktree", async () => {
    // EN: Arrange: absolute `git.topic_worktree` paths outside the bolt worktree by name whose real path lies in it.
    // RU: Подготовка: абсолютные пути `git.topic_worktree` вне рабочего дерева болта по имени, чей реальный путь лежит в
    // RU: нем.
    // EN: The real trusted level refuses each of them (topic-level-symlink-in-bolt-worktree#AC-1).
    // RU: Настоящий доверенный уровень отклоняет каждый из них (topic-level-symlink-in-bolt-worktree#AC-1).
    const cases = await arrangeRefused(SYMLINK_INSIDE);

    // EN: Act and assert: the comparisons use real paths, so each one is rejected with the reason, on the real path and
    // EN: with a hand-built trusted result naming the symlinked path.
    // RU: Действие и проверка: сравнения идут по реальным путям, поэтому каждый путь отклоняется с причиной - и на
    // RU: настоящем пути, и с вручную построенным доверенным результатом, называющим путь через ссылку.
    await Promise.all(cases.map(expectRefusedCase));
  });

  it("f-45c73cae0411 throws when the topic worktree checked out on the topic branch lies inside the bolt worktree", async () => {
    // EN: Arrange: the topic branch is checked out in a linked work tree created inside the bolt worktree; the real
    // EN: trusted level refuses it before the work tree list is read, and the hand-built trusted result reads the topic
    // EN: from that listed topic worktree.
    // RU: Подготовка: тематическая ветка выгружена в связанное рабочее дерево, созданное внутри рабочего дерева болта;
    // RU: настоящий доверенный уровень отклоняет его до чтения списка рабочих деревьев, а вручную построенный доверенный
    // RU: результат читает тему из этого перечисленного тематического дерева.
    const [item] = await arrangeRefused(
      [
        {
          name: "a topic work tree nested in the bolt worktree",
          options: {
            topicBranch: FEATURE_TOPIC,
            topicWorktree: (paths) => join(paths.worktree, "topic-wt"),
            prepare: (paths) => {
              gitSync(
                paths.topic,
                "worktree",
                "add",
                "-q",
                join(paths.worktree, "topic-wt"),
                FEATURE_TOPIC,
              );
            },
          },
          resolved: (paths) => join(paths.worktree, "topic-wt"),
        },
      ],
      (relation, paths) => relation.resolved(paths),
    );
    if (item === undefined) {
      throw new Error("the nested topic work tree fixture was not built");
    }

    // EN: Act and assert.
    // RU: Действие и проверка.
    await expectRefusedCase(item);
  });

  it("f-45c73cae0411 aidlc-run ask and answer fail with the reason and write no log", async () => {
    // EN: Arrange: bolt worktrees whose `git.topic_worktree` is `.` or `memory-bank`; the answered one holds a pending
    // EN: question in its own log copy.
    // RU: Подготовка: рабочие деревья болта с `git.topic_worktree` `.` или `memory-bank`; в копии журнала того, на
    // RU: который отвечают, есть ожидающий вопрос.
    const [askedSelf, askedInside, answered] = await arrangeRefused([
      RELATIVE_INSIDE[0] as Relation,
      RELATIVE_INSIDE[1] as Relation,
      RELATIVE_INSIDE[0] as Relation,
    ]);
    if (
      askedSelf === undefined ||
      askedInside === undefined ||
      answered === undefined
    ) {
      throw new Error("the ask and answer fixtures were not built");
    }
    writeLog(answered.paths.worktree, [questionLine({ id: "q-0000000a" })]);
    const before = rawLog(answered.paths.worktree);

    // EN: Act: a coordinator session runs ask and answer with the bolt worktree as its root.
    // RU: Действие: сессия координатора выполняет ask и answer с рабочим деревом болта в качестве корня.
    const asks = await Promise.all(
      [askedSelf, askedInside].map(async (item) => ({
        ...item,
        result: await run(item.paths.worktree, askArgs(["--json"])),
      })),
    );
    const answer = await run(answered.paths.worktree, [
      "answer",
      "q-0000000a",
      "--intent",
      INTENT,
      "--option",
      "approve",
      "--approved-by",
      HUMAN,
    ]);

    // EN: Assert: each command fails with an error carrying the fail-closed reason of the trusted level, which names the
    // EN: resolved path and the bolt worktree; no log is created in the bolt worktree, inside it, or in the topic
    // EN: repository, and the answered log is unchanged.
    // RU: Проверка: каждая команда завершается ошибкой с причиной отказа доверенного уровня, называющей разрешенный путь
    // RU: и рабочее дерево болта; журнал не создается ни в рабочем дереве болта, ни внутри него, ни в тематическом
    // RU: репозитории, а журнал, на вопрос которого отвечают, не меняется.
    for (const { name, paths, resolved, reason, result } of asks) {
      expect(result.exitCode, `${name}: ${result.stdout}`).not.toBe(0);
      expect(result.stderr, name).toMatch(/^error: /m);
      expect(result.stderr, name).toContain(resolved);
      expect(result.stderr, name).toContain(paths.worktree);
      expect(result.stderr, name).toContain(reason);
      expect(existsSync(eventsFile(paths.worktree)), name).toBe(false);
      expect(existsSync(eventsFile(resolved)), name).toBe(false);
      expect(existsSync(eventsFile(paths.topic)), name).toBe(false);
    }
    expect(answer.exitCode, answer.stdout).not.toBe(0);
    expect(answer.stderr).toMatch(/^error: /m);
    expect(answer.stderr).toContain(answered.paths.worktree);
    expect(answer.stderr).toContain(answered.reason);
    expect(rawLog(answered.paths.worktree)).toBe(before);
    expect(existsSync(eventsFile(answered.paths.topic))).toBe(false);
  });
});

describe("topic-worktree-not-bolt-worktree#AC-2: a trusted topic worktree outside the bolt worktree", () => {
  it("f-45c73cae0411 returns a topic worktree outside the bolt worktree unchanged and rejects every path relation inside it", async () => {
    // EN: Arrange: the finite table of path relations between the trusted topic worktree and the bolt worktree; outside
    // EN: relations include siblings whose path starts with the bolt worktree path, inside relations pair with them.
    // RU: Подготовка: конечная таблица отношений путей между доверенным тематическим рабочим деревом и рабочим деревом
    // RU: болта; внешние отношения включают соседей, чей путь начинается с пути рабочего дерева болта, внутренние
    // RU: составляют им пару.
    const outside = await arrange(OUTSIDE);
    const inside = await arrangeRefused([
      RELATIVE_INSIDE[0] as Relation,
      RELATIVE_INSIDE[3] as Relation,
      SYMLINK_INSIDE[0] as Relation,
    ]);

    // EN: Act.
    // RU: Действие.
    const returned = await Promise.all(
      outside.map(async (item) => ({
        ...item,
        outcome: await outcomeOf(item.paths.worktree),
      })),
    );

    // EN: Assert: an outside topic worktree is returned exactly as the trusted topic names it; an inside one throws,
    // EN: on the real path with the fail-closed reason and with a hand-built trusted result naming it.
    // RU: Проверка: внешнее тематическое рабочее дерево возвращается ровно так, как его называет доверенная тема;
    // RU: внутреннее приводит к ошибке - на настоящем пути с причиной отказа и с вручную построенным доверенным
    // RU: результатом, называющим его.
    for (const { name, resolved, outcome } of returned) {
      expect(outcome, name).toEqual({ root: resolved });
    }
    await Promise.all(inside.map(expectRefusedCase));
  });
});
