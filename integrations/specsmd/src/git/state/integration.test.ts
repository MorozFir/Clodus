// EN: Tests of story integration-state-from-git (AC-3, AC-4, EC-1..EC-5): the shared lookup `integrationOf` finds the
// EN: integration commit of a bolt in the history of the topic branch by an exact `Bolt` trailer or by the historical
// EN: integration subject with the intent of the bolt. Temporary repositories with commits crafted by real git.
// RU: Тесты истории integration-state-from-git (AC-3, AC-4, EC-1..EC-5): общий поиск `integrationOf` находит коммит
// RU: интеграции болта в истории ветки topic по точному трейлеру `Bolt` или по историческому заголовку интеграции с
// RU: интентом болта. Временные репозитории с коммитами, созданными настоящим git.
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  writeFiles,
} from "../../shared/test-helpers.js";
import { RefusalError } from "../errors.js";
import {
  assertProperty,
  boltTrailers,
  dropCommitObject,
  headOf,
} from "../test-helpers.js";
import { integrationOf } from "./integration.js";

afterEach(cleanupTempDirs);

const INTENT = "alpha-1a2b3c4d";
const OTHER_INTENT = "beta-9f8e7d6c";
const BOLT = "core-naming-1a2b3c4d";
const TOPIC = "feature/t";

// EN: A repository on the topic branch `feature/t`, started from `main`.
// RU: Репозиторий на ветке topic `feature/t`, начатой от `main`.
function topicRepo(): string {
  const repo = makeRepo();
  gitSync(repo, "checkout", "-q", "-b", TOPIC);
  return repo;
}

// EN: An empty commit with the subject and the further paragraphs of its message; returns the commit.
// RU: Пустой коммит с заголовком и следующими абзацами сообщения; возвращает коммит.
function commit(dir: string, subject: string, ...paragraphs: string[]): string {
  gitSync(
    dir,
    "commit",
    "-q",
    "--allow-empty",
    "-m",
    subject,
    ...paragraphs.flatMap((paragraph) => ["-m", paragraph]),
  );
  return headOf(dir);
}

// EN: A `--no-ff` merge of a side branch with one commit into the current branch, with the given message.
// RU: Слияние `--no-ff` боковой ветки с одним коммитом в текущую ветку с заданным сообщением.
function mergeSide(dir: string, name: string, ...paragraphs: string[]): string {
  const current = gitSync(dir, "rev-parse", "--abbrev-ref", "HEAD");
  gitSync(dir, "checkout", "-q", "-b", name);
  writeFiles(dir, { [`${name}.txt`]: `${name}\n` });
  gitSync(dir, "add", "-A");
  commit(dir, `feat(core): work on ${name}`);
  gitSync(dir, "checkout", "-q", current);
  gitSync(
    dir,
    "merge",
    "-q",
    "--no-ff",
    ...paragraphs.flatMap((paragraph) => ["-m", paragraph]),
    name,
  );
  return headOf(dir);
}

// EN: A commit on a branch that the topic branch does not contain; the topic branch stays checked out.
// RU: Коммит в ветке, которую не содержит ветка topic; ветка topic остается выбранной.
let sides = 0;
function unreachable(
  dir: string,
  subject: string,
  ...paragraphs: string[]
): string {
  sides += 1;
  gitSync(dir, "checkout", "-q", "-b", `side-${String(sides)}`);
  const made = commit(dir, subject, ...paragraphs);
  gitSync(dir, "checkout", "-q", TOPIC);
  return made;
}

describe("integrationOf by trailer", () => {
  it("integration-state-from-git#AC-3 a reachable commit whose trailer Bolt equals the bolt id is the integration commit, with merge false for a plain commit and true for a merge", async () => {
    const repo = topicRepo();
    const plain = commit(
      repo,
      `docs(core): complete bolt ${BOLT}`,
      boltTrailers(BOLT, INTENT),
    );
    expect(await integrationOf(repo, BOLT, INTENT, TOPIC)).toEqual({
      commit: plain,
      merge: false,
    });
    const merge = mergeSide(
      repo,
      "side-merge",
      "chore(core): merge the side branch",
      boltTrailers(BOLT, INTENT),
    );
    expect(await integrationOf(repo, BOLT, INTENT, TOPIC)).toEqual({
      commit: merge,
      merge: true,
    });
  });

  it.each([
    {
      label: "a trailer value with a suffix (A-x)",
      arrange: (dir: string) => {
        commit(dir, "feat(core): x", `Bolt: ${BOLT}-x\nIntent: ${INTENT}`);
      },
    },
    {
      label: "a trailer value with a prefix (x-A)",
      arrange: (dir: string) => {
        commit(dir, "feat(core): x", `Bolt: x-${BOLT}\nIntent: ${INTENT}`);
      },
    },
    {
      label: "the id inside a body line that is not a trailer",
      arrange: (dir: string) => {
        commit(
          dir,
          "feat(core): x",
          `This change mentions Bolt: ${BOLT} inside a sentence.`,
          "Reviewed on the topic branch.",
        );
      },
    },
    {
      label:
        "the id surrounded by spaces in the last paragraph that is not a trailer",
      arrange: (dir: string) => {
        commit(dir, "feat(core): x", `The value ${BOLT} is named here.`);
      },
    },
    {
      label: "a trailer with another key",
      arrange: (dir: string) => {
        commit(dir, "feat(core): x", `Refs: ${BOLT}`);
      },
    },
    {
      label:
        "a trailer Bolt: A on a commit that is not reachable from the topic",
      arrange: (dir: string) => {
        unreachable(dir, "feat(core): x", boltTrailers(BOLT, INTENT));
      },
    },
  ])(
    "integration-state-from-git#AC-3 $label does not count",
    async ({ arrange }) => {
      const repo = topicRepo();
      arrange(repo);
      expect(await integrationOf(repo, BOLT, INTENT, TOPIC)).toBeNull();
    },
  );

  it("integration-state-from-git#AC-3 property: integrationOf returns a commit only when it is reachable and its Bolt trailer equals the id exactly or its subject is the integration subject of the bolt's intent", async () => {
    const kinds = [
      "trailer-exact",
      "trailer-suffix",
      "trailer-prefix",
      "body-line",
      "subject-own-intent",
      "subject-other-intent",
      "plain",
    ] as const;
    type Kind = (typeof kinds)[number];
    const spec = fc.record({
      kind: fc.constantFrom(...kinds),
      reachable: fc.boolean(),
    });
    const ids = fc.stringMatching(/^[a-z][a-z0-9]{0,5}(-[a-z0-9]{1,6}){1,2}$/);
    const message = (kind: Kind, id: string): string[] => {
      switch (kind) {
        case "trailer-exact":
          return ["feat(core): work", boltTrailers(id, INTENT)];
        case "trailer-suffix":
          return ["feat(core): work", `Bolt: ${id}-x\nIntent: ${INTENT}`];
        case "trailer-prefix":
          return ["feat(core): work", `Bolt: x-${id}\nIntent: ${INTENT}`];
        case "body-line":
          return [
            "feat(core): work",
            `Mentions Bolt: ${id} in the body.`,
            "Closing paragraph.",
          ];
        case "subject-own-intent":
          return [`merge(${INTENT}): integrate bolt ${id}`];
        case "subject-other-intent":
          return [`merge(${OTHER_INTENT}): integrate bolt ${id}`];
        case "plain":
          return ["feat(core): unrelated work"];
      }
    };
    // EN: A plain example first, so the failure of the lookup itself is reported before the runner shrinks.
    // RU: Сначала простой пример, чтобы сбой самого поиска сообщался до сжатия запуском.
    const example = topicRepo();
    const found = commit(
      example,
      "feat(core): work",
      boltTrailers(BOLT, INTENT),
    );
    expect(await integrationOf(example, BOLT, INTENT, TOPIC)).toEqual({
      commit: found,
      merge: false,
    });
    await assertProperty(
      fc.asyncProperty(
        ids,
        fc.array(spec, { minLength: 1, maxLength: 4 }),
        async (id, specs) => {
          const repo = topicRepo();
          let expected: string | null = null;
          for (const item of specs) {
            const [subject = "", ...rest] = message(item.kind, id);
            if (item.reachable) {
              const made = commit(repo, subject, ...rest);
              if (
                item.kind === "trailer-exact" ||
                item.kind === "subject-own-intent"
              ) {
                expected = made;
              }
            } else {
              unreachable(repo, subject, ...rest);
            }
          }
          const result = await integrationOf(repo, id, INTENT, TOPIC);
          expect(result?.commit ?? null).toBe(expected);
        },
      ),
      { numRuns: 15 },
    );
  });
});

describe("integrationOf by the historical subject", () => {
  it("integration-state-from-git#AC-4 a reachable merge with the subject merge(<intent of the bolt>): integrate bolt A and no trailer counts as the integration commit of A", async () => {
    const repo = topicRepo();
    const merge = mergeSide(
      repo,
      "old-work",
      `merge(${INTENT}): integrate bolt ${BOLT}`,
      `Merge old-work into ${TOPIC}.`,
    );
    expect(await integrationOf(repo, BOLT, INTENT, TOPIC)).toEqual({
      commit: merge,
      merge: true,
    });
  });

  it.each([
    {
      label: "the intent of another intent",
      subject: `merge(${OTHER_INTENT}): integrate bolt ${BOLT}`,
    },
    {
      label: "another bolt id with A as its prefix",
      subject: `merge(${INTENT}): integrate bolt ${BOLT}-x`,
    },
    {
      label: "a stage instead of a bolt",
      subject: `merge(${INTENT}): integrate stage ${BOLT}`,
    },
  ])(
    "integration-state-from-git#AC-4 a historical subject with $label does not count",
    async ({ subject }) => {
      const repo = topicRepo();
      mergeSide(repo, "old-work", subject);
      expect(await integrationOf(repo, BOLT, INTENT, TOPIC)).toBeNull();
    },
  );
});

describe("integrationOf edge cases", () => {
  it("integration-state-from-git#EC-1 two reachable commits with the trailer Bolt: A report the newest one", async () => {
    const repo = topicRepo();
    const first = mergeSide(
      repo,
      "first",
      `merge(${INTENT}): integrate bolt ${BOLT}`,
      boltTrailers(BOLT, INTENT),
    );
    gitSync(repo, "revert", "--no-edit", "-m", "1", first);
    const second = mergeSide(
      repo,
      "second",
      `merge(${INTENT}): integrate bolt ${BOLT}`,
      boltTrailers(BOLT, INTENT),
    );
    expect(await integrationOf(repo, BOLT, INTENT, TOPIC)).toEqual({
      commit: second,
      merge: true,
    });
  });

  it("integration-state-from-git#EC-2 a reverted integration merge still counts as integrated (ancestry only, documented limitation)", async () => {
    const repo = topicRepo();
    const merge = mergeSide(
      repo,
      "work",
      `merge(${INTENT}): integrate bolt ${BOLT}`,
      boltTrailers(BOLT, INTENT),
    );
    gitSync(repo, "revert", "--no-edit", "-m", "1", merge);
    expect(headOf(repo)).not.toBe(merge);
    expect(await integrationOf(repo, BOLT, INTENT, TOPIC)).toEqual({
      commit: merge,
      merge: true,
    });
  });

  it("integration-state-from-git#EC-3 a topic branch that does not exist locally makes the lookup use HEAD", async () => {
    const repo = makeRepo();
    const made = commit(
      repo,
      `docs(core): complete bolt ${BOLT}`,
      boltTrailers(BOLT, INTENT),
    );
    gitSync(repo, "checkout", "-q", "--detach");
    expect(
      gitSync(
        repo,
        "for-each-ref",
        "--format=%(refname)",
        "refs/heads/feature",
      ),
    ).toBe("");
    expect(await integrationOf(repo, BOLT, INTENT, "feature/finished")).toEqual(
      { commit: made, merge: false },
    );
  });

  it("integration-state-from-git#EC-3 an existing topic branch is the reference ref, not HEAD", async () => {
    const repo = topicRepo();
    gitSync(repo, "checkout", "-q", "-b", "elsewhere");
    commit(
      repo,
      `docs(core): complete bolt ${BOLT}`,
      boltTrailers(BOLT, INTENT),
    );
    expect(await integrationOf(repo, BOLT, INTENT, TOPIC)).toBeNull();
  });

  it.each([
    {
      label: "a legacy id without a hash is matched exactly",
      trailer: "legacy-work",
      lookup: "legacy-work",
      found: true,
    },
    {
      label: "a legacy id does not match a trailer that adds a hash",
      trailer: "legacy-work-1a2b3c4d",
      lookup: "legacy-work",
      found: false,
    },
    {
      label: "a hashed id does not match the trailer of its legacy form",
      trailer: "legacy-work",
      lookup: "legacy-work-1a2b3c4d",
      found: false,
    },
  ])(
    "integration-state-from-git#EC-4 $label",
    async ({ trailer, lookup, found }) => {
      const repo = topicRepo();
      const made = commit(
        repo,
        "docs(core): complete bolt",
        `Bolt: ${trailer}\nIntent: verification-agents`,
      );
      const result = await integrationOf(
        repo,
        lookup,
        "verification-agents",
        TOPIC,
      );
      expect(result).toEqual(found ? { commit: made, merge: false } : null);
    },
  );

  it("integration-state-from-git#EC-5 a history walk that fails is refused with exit 3 instead of reporting no integration", async () => {
    const repo = topicRepo();
    const middle = commit(repo, "feat(core): middle");
    commit(repo, "feat(core): top");
    dropCommitObject(repo, middle);
    const error = await integrationOf(repo, BOLT, INTENT, TOPIC).then(
      () => undefined,
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(RefusalError);
    expect((error as RefusalError).exitCode).toBe(3);
  });
});
