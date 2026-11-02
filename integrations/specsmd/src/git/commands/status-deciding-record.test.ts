// EN: Tests of story git-integration-robustness (AC-3) for finding f-b58c0af0edd0: when the current tree holds no
// EN: `requirements.md` of the intent and other registered worktrees do, the record that decides is chosen by its
// EN: content, not by the position of its worktree in `git worktree list`: a block of schema `aidlc-git-state/v2` wins
// EN: over a v1 block, and among v2 blocks the one in the worktree that the record names as `topic_worktree` wins.
// EN: `aidlc-git status` and `readIntegrationIntent` of `integrate` give the same choice for either placement of the
// EN: records. Temporary repositories: the main work tree and two linked worktrees, one of them the current tree.
// RU: Тесты истории git-integration-robustness (AC-3) для замечания f-b58c0af0edd0: когда текущее дерево не содержит
// RU: `requirements.md` интента, а другие зарегистрированные worktree содержат, решающая запись выбирается по
// RU: содержимому, а не по позиции ее worktree в `git worktree list`: блок схемы `aidlc-git-state/v2` побеждает блок
// RU: v1, а среди блоков v2 побеждает блок в worktree, который запись называет `topic_worktree`. `aidlc-git status` и
// RU: `readIntegrationIntent` команды `integrate` дают один и тот же выбор при любом размещении записей. Временные
// RU: репозитории: основное рабочее дерево и два связанных worktree, одно из них - текущее дерево.
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import { loadGitConfig } from "../config/config.js";
import type { Logger } from "../../shared/log.js";
import {
  STATE_V2,
  fixedClock,
  intentFileOf,
  intentRequirementsMd,
  makeHistoryRepo,
  makeRealTempDir,
  parseSingleJson,
  runGitCli,
} from "../test-helpers.js";
import { FakeOrca } from "../worktree/test-helpers.js";
import { readIntegrationIntent } from "./integrate-resolve.js";

afterEach(cleanupTempDirs);

const INTENT = "deciding-5e6f7a8b";
const BOLT = "core-work-5e6f7a8b";
const MAIN_BRANCH = "feature/main-tree";
const LINKED_BRANCH = "feature/linked-tree";

interface Trees {
  /** EN: Main work tree, first in `git worktree list`. RU: Основное рабочее дерево, первое в `git worktree list`. */
  readonly main: string;
  /** EN: Linked worktree on `LINKED_BRANCH`. RU: Связанный worktree на `LINKED_BRANCH`. */
  readonly linked: string;
  /** EN: Linked worktree without the record, where the commands run. RU: Связанный worktree без записи, где выполняются команды. */
  readonly current: string;
}

type Placement = "main" | "linked";

// EN: The main work tree on `MAIN_BRANCH` and two linked worktrees in empty temporary directories next to it (so
// EN: `worktree_root` stays inside the parent directory of each tree); no tree holds the intent yet.
// RU: Основное рабочее дерево на `MAIN_BRANCH` и два связанных worktree в пустых временных каталогах рядом с ним
// RU: (чтобы `worktree_root` оставался внутри родительского каталога каждого дерева); ни одно дерево пока не содержит
// RU: интент.
function makeTrees(): Trees {
  const { repo } = makeHistoryRepo();
  gitSync(repo, "checkout", "-q", "-b", MAIN_BRANCH);
  const linked = makeRealTempDir("aidlc-linked-");
  const current = makeRealTempDir("aidlc-current-");
  gitSync(repo, "worktree", "add", "-q", "-b", LINKED_BRANCH, linked, "HEAD");
  gitSync(repo, "worktree", "add", "-q", "-b", "feature/current", current);
  return { main: repo, linked, current };
}

const pathOf = (trees: Trees, placement: Placement): string =>
  placement === "main" ? trees.main : trees.linked;

const branchOf = (placement: Placement): string =>
  placement === "main" ? MAIN_BRANCH : LINKED_BRANCH;

const other = (placement: Placement): Placement =>
  placement === "main" ? "linked" : "main";

// EN: Writes the record of the intent with `block` into the tree at `placement` (not committed).
// RU: Записывает запись интента с блоком `block` в дерево по `placement` (без коммита).
function placeRecord(
  trees: Trees,
  placement: Placement,
  block: Record<string, string | null>,
): void {
  writeFiles(pathOf(trees, placement), {
    [intentFileOf(INTENT)]: intentRequirementsMd(block, INTENT),
  });
}

// EN: The v2 block of the intent whose topic worktree is the tree at `topic`.
// RU: Блок v2 интента, worktree topic которого - дерево по `topic`.
function v2Block(
  trees: Trees,
  topic: Placement,
  provider: string,
): Record<string, string | null> {
  return {
    schema: STATE_V2,
    topic_branch: branchOf(topic),
    target_branch: "main",
    topic_worktree: pathOf(trees, topic),
    provider,
  };
}

// EN: A v1 block of the same intent, as an unconverted copy of the record holds it.
// RU: Блок v1 того же интента, как его содержит непреобразованная копия записи.
function v1Block(
  trees: Trees,
  topic: Placement,
): Record<string, string | null> {
  return {
    schema: "aidlc-git-state/v1",
    topic_branch: branchOf(topic),
    base_branch: "main",
    topic_worktree: pathOf(trees, topic),
    provider: "orca",
  };
}

interface TopicOfStatus {
  readonly branch: string;
  readonly worktree: string | null;
  readonly provider: string | null;
}

interface Outcome {
  readonly code: number;
  readonly err: string;
  readonly topic: TopicOfStatus | null | undefined;
}

async function statusIn(trees: Trees): Promise<Outcome> {
  const run = await runGitCli(trees.current, [
    "status",
    "--intent",
    INTENT,
    "--json",
  ]);
  if (run.code !== 0) {
    return { code: run.code, err: run.err, topic: undefined };
  }
  const result = parseSingleJson(run.out)["result"] as {
    intents: { topic: TopicOfStatus | null }[];
  };
  return { code: run.code, err: run.err, topic: result.intents[0]?.topic };
}

const PLACEMENTS: readonly Placement[] = ["main", "linked"];

describe("status: the deciding record of an intent held only by other worktrees", () => {
  it("git-integration-robustness#AC-3 f-b58c0af0edd0 a v2 record in the topic worktree and a v1 record in another worktree: status chooses the v2 record and does not refuse, for either placement", async () => {
    const chosen: { topic: Placement; worktree: string; outcome: Outcome }[] =
      [];
    for (const topic of PLACEMENTS) {
      const trees = makeTrees();
      placeRecord(trees, topic, v2Block(trees, topic, "git"));
      placeRecord(trees, other(topic), v1Block(trees, topic));
      chosen.push({
        topic,
        worktree: pathOf(trees, topic),
        outcome: await statusIn(trees),
      });
    }
    for (const { topic, worktree, outcome } of chosen) {
      expect(outcome.code, `${topic}: ${outcome.err}`).toBe(0);
      expect(outcome.topic, topic).toEqual(
        expect.objectContaining({
          branch: branchOf(topic),
          worktree,
          provider: "git",
        }),
      );
    }
  });

  it("git-integration-robustness#AC-3 f-b58c0af0edd0 for either placement of two v2 records, status decides by the record in the worktree named as topic_worktree", async () => {
    const chosen: { topic: Placement; worktree: string; outcome: Outcome }[] =
      [];
    for (const topic of PLACEMENTS) {
      const trees = makeTrees();
      placeRecord(trees, topic, v2Block(trees, topic, "git"));
      placeRecord(trees, other(topic), v2Block(trees, topic, "orca"));
      chosen.push({
        topic,
        worktree: pathOf(trees, topic),
        outcome: await statusIn(trees),
      });
    }
    for (const { topic, worktree, outcome } of chosen) {
      expect(outcome.code, `${topic}: ${outcome.err}`).toBe(0);
      expect(outcome.topic, topic).toEqual(
        expect.objectContaining({
          branch: branchOf(topic),
          worktree,
          provider: "git",
        }),
      );
    }
  });
});

// EN: A logger that drops every message; `readIntegrationIntent` writes none.
// RU: Логгер, отбрасывающий все сообщения; `readIntegrationIntent` их не пишет.
const SILENT: Logger = {
  level: "error",
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

describe("integrate: the deciding record of an intent held only by other worktrees", () => {
  it("git-integration-robustness#AC-3 f-b58c0af0edd0 for either placement of two v2 records, readIntegrationIntent of a bolt target returns the record in the worktree named as topic_worktree", async () => {
    const chosen: { topic: Placement; provider: unknown; branch: string }[] =
      [];
    for (const topic of PLACEMENTS) {
      const trees = makeTrees();
      placeRecord(trees, topic, v2Block(trees, topic, "git"));
      placeRecord(trees, other(topic), v2Block(trees, topic, "orca"));
      const found = await readIntegrationIntent(
        {
          root: trees.current,
          config: await loadGitConfig(trees.current),
          orca: new FakeOrca({
            repo: trees.main,
            root: makeRealTempDir("aidlc-orca-"),
          }),
          now: fixedClock,
          logger: SILENT,
        },
        INTENT,
        { kind: "bolt", id: BOLT },
      );
      chosen.push({
        topic,
        provider: found.block["provider"],
        branch: found.topic,
      });
    }
    expect(chosen).toEqual(
      PLACEMENTS.map((topic) => ({
        topic,
        provider: "git",
        branch: branchOf(topic),
      })),
    );
  });
});
