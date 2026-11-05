// EN: Tests of story git-integration-robustness (AC-2) for finding f-d8ec12211553: `IntegrationHistory.read` bounds the
// EN: walk of the history with `--grep` filters of `git log`, so only commits with a `Bolt` trailer or the integration
// EN: subject `merge(<intent>): integrate bolt <bolt>` are listed; an oversized output (`ExecError` with code
// EN: `exec-output-limit`) or a failed walk is a refusal (exit 3) naming the ref; `find` answers as the unrestricted walk.
// EN: Temporary repositories with commits made by real git; the git runner delegates to the default one and records
// EN: the arguments and the output.
// RU: Тесты истории git-integration-robustness (AC-2) для замечания f-d8ec12211553: `IntegrationHistory.read`
// RU: ограничивает обход истории фильтрами `--grep` у `git log`, поэтому перечисляются только коммиты с трейлером
// RU: `Bolt` или заголовком интеграции `merge(<intent>): integrate bolt <bolt>`; слишком большой вывод (`ExecError` с
// RU: кодом `exec-output-limit`) или неудачный обход - отказ (код 3) с указанием ссылки; `find` отвечает как
// RU: неограниченный обход. Временные репозитории с коммитами настоящего git; запуск git делегирует запуску по
// RU: умолчанию и записывает аргументы и вывод.
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { ExecError } from "../../shared/errors.js";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  writeFiles,
} from "../../shared/test-helpers.js";
import { RefusalError } from "../errors.js";
import { assertProperty, boltTrailers, headOf } from "../test-helpers.js";
import { defaultGitRun } from "../worktree/git-run.js";
import type { GitRun, GitRunResult } from "../worktree/types.js";
import { IntegrationHistory } from "./integration.js";

afterEach(cleanupTempDirs);

const INTENT = "alpha-1a2b3c4d";
const OTHER_INTENT = "beta-9f8e7d6c";
const BOLT = "core-naming-1a2b3c4d";
const OTHER_BOLT = "core-other-1a2b3c4d";
const TOPIC = "feature/t";
const REF = `refs/heads/${TOPIC}`;

interface LogCall {
  readonly args: readonly string[];
  readonly result: GitRunResult;
}

// EN: A git runner that delegates to the default runner and records every `git log` call with its result.
// RU: Запуск git, делегирующий запуску по умолчанию и записывающий каждый вызов `git log` с результатом.
function recordingRun(calls: LogCall[]): GitRun {
  return async (args, options) => {
    const result = await defaultGitRun(args, options);
    if (args[0] === "log") {
      calls.push({ args: [...args], result });
    }
    return result;
  };
}

// EN: Commit ids of the records that `git log` printed: the first of the four NUL-ended fields of each record.
// RU: Идентификаторы коммитов записей, напечатанных `git log`: первое из четырех полей каждой записи, завершенных NUL.
function listedCommits(stdout: string): string[] {
  const fields = stdout.split("\0");
  const commits: string[] = [];
  for (let index = 0; index + 4 <= fields.length; index += 4) {
    commits.push((fields[index] ?? "").replace(/^\n+/, ""));
  }
  return commits;
}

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

// EN: A `--no-ff` merge of a side branch with one commit into the topic branch, with the given message.
// RU: Слияние `--no-ff` боковой ветки с одним коммитом в ветку topic с заданным сообщением.
function mergeSide(dir: string, name: string, ...paragraphs: string[]): string {
  gitSync(dir, "checkout", "-q", "-b", name);
  writeFiles(dir, { [`${name}.txt`]: `${name}\n` });
  gitSync(dir, "add", "-A");
  commit(dir, `feat(core): work on ${name}`);
  gitSync(dir, "checkout", "-q", TOPIC);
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

// EN: The error that `exec` raises when the output of git exceeds its limit.
// RU: Ошибка, которую `exec` поднимает, когда вывод git превышает предел.
function outputLimit(args: readonly string[]): ExecError {
  return new ExecError(["git", ...args], "output exceeded 67108864 bytes", {
    code: "exec-output-limit",
  });
}

async function refusalOf(promise: Promise<unknown>): Promise<RefusalError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(RefusalError);
    return error as RefusalError;
  }
  throw new Error("the history read was not refused");
}

describe("bounded read of the integration history", () => {
  it("git-integration-robustness#AC-2 f-d8ec12211553 git log gets --grep filters and lists only the commits with a Bolt trailer or the integration subject", async () => {
    const repo = topicRepo();
    const initial = headOf(repo);
    const plain1 = commit(repo, "feat(core): first work");
    const trailer = commit(
      repo,
      `docs(core): complete bolt ${BOLT}`,
      boltTrailers(BOLT, INTENT),
    );
    const plain2 = commit(repo, "fix(core): second work");
    const subject = commit(
      repo,
      `merge(${INTENT}): integrate bolt ${OTHER_BOLT}`,
    );
    const plain3 = commit(repo, "docs(core): notes about bolts");
    const calls: LogCall[] = [];
    await IntegrationHistory.read(repo, REF, recordingRun(calls));
    expect(calls).toHaveLength(1);
    const call = calls[0];
    expect(call?.args.some((arg) => arg.startsWith("--grep"))).toBe(true);
    expect(call?.result.status).toBe(0);
    const listed = listedCommits(call?.result.stdout ?? "");
    expect([...listed].sort()).toEqual([trailer, subject].sort());
    for (const unrelated of [initial, plain1, plain2, plain3]) {
      expect(listed).not.toContain(unrelated);
    }
  });

  it("git-integration-robustness#AC-2 f-d8ec12211553 an output of git log over the limit of exec is refused with exit 3 naming the ref", async () => {
    const repo = topicRepo();
    commit(repo, `docs(core): complete bolt ${BOLT}`, boltTrailers(BOLT));
    const run: GitRun = (args, options) =>
      args[0] === "log"
        ? Promise.reject(outputLimit(args))
        : defaultGitRun(args, options);
    const refusal = await refusalOf(IntegrationHistory.read(repo, REF, run));
    expect(refusal.exitCode).toBe(3);
    expect(refusal.message).toContain(REF);
  });

  it("regression git-integration-robustness#AC-2 a git log that exits non-zero is refused with exit 3 naming the ref", async () => {
    const repo = topicRepo();
    const run: GitRun = (args, options) =>
      args[0] === "log"
        ? Promise.resolve({
            status: 128,
            stdout: "",
            stderr: "fatal: bad object",
          })
        : defaultGitRun(args, options);
    const refusal = await refusalOf(IntegrationHistory.read(repo, REF, run));
    expect(refusal.exitCode).toBe(3);
    expect(refusal.message).toContain(REF);
  });

  it("regression git-integration-robustness#AC-2 find still returns a trailer merge and a historical-subject merge", async () => {
    const repo = topicRepo();
    const trailerMerge = mergeSide(
      repo,
      "side-trailer",
      `merge(${INTENT}): integrate bolt ${BOLT}`,
      boltTrailers(BOLT, INTENT),
    );
    commit(repo, "feat(core): between");
    const historical = mergeSide(
      repo,
      "side-historical",
      `merge(${INTENT}): integrate bolt ${OTHER_BOLT}`,
    );
    commit(repo, "feat(core): after");
    const history = await IntegrationHistory.read(repo, REF);
    expect(history.find(BOLT, INTENT)).toEqual({
      commit: trailerMerge,
      merge: true,
    });
    expect(history.find(OTHER_BOLT, INTENT)).toEqual({
      commit: historical,
      merge: true,
    });
    expect(history.find(OTHER_BOLT, OTHER_INTENT)).toBeNull();
  });
});

// EN: Kinds of commits of the generated histories; `plain` commits carry neither a `Bolt` trailer nor the subject.
// RU: Виды коммитов генерируемых историй; коммиты `plain` не несут ни трейлера `Bolt`, ни заголовка.
type Kind =
  | "plain"
  | "trailer"
  | "trailer-other-bolt"
  | "subject"
  | "subject-other-intent"
  | "lowercase-key";

const KINDS: readonly Kind[] = [
  "plain",
  "trailer",
  "trailer-other-bolt",
  "subject",
  "subject-other-intent",
  "lowercase-key",
];

function commitOfKind(repo: string, kind: Kind, index: number): string {
  switch (kind) {
    case "plain":
      return commit(repo, `feat(core): work ${String(index)}`);
    case "trailer":
      return commit(
        repo,
        `docs(core): complete bolt ${BOLT}`,
        boltTrailers(BOLT, INTENT),
      );
    case "trailer-other-bolt":
      return commit(
        repo,
        `docs(core): complete bolt ${OTHER_BOLT}`,
        boltTrailers(OTHER_BOLT, INTENT),
      );
    case "subject":
      return commit(repo, `merge(${INTENT}): integrate bolt ${BOLT}`);
    case "subject-other-intent":
      return commit(repo, `merge(${OTHER_INTENT}): integrate bolt ${BOLT}`);
    case "lowercase-key":
      return commit(
        repo,
        `docs(core): note ${String(index)}`,
        `bolt: ${BOLT}\nIntent: ${INTENT}`,
      );
  }
}

describe("bounded read of the integration history, property", () => {
  it("git-integration-robustness#AC-2 f-d8ec12211553 for any history find returns the newest commit with the exact trailer or subject, as the unrestricted walk, and no plain commit is listed", async () => {
    await assertProperty(
      fc.asyncProperty(
        fc.array(fc.constantFrom(...KINDS), { minLength: 1, maxLength: 6 }),
        async (kinds) => {
          const repo = topicRepo();
          const plain = [headOf(repo)];
          let expected: string | null = null;
          for (const [index, kind] of kinds.entries()) {
            const made = commitOfKind(repo, kind, index);
            if (kind === "plain") {
              plain.push(made);
            }
            if (kind === "trailer" || kind === "subject") {
              expected = made;
            }
          }
          const calls: LogCall[] = [];
          const history = await IntegrationHistory.read(
            repo,
            REF,
            recordingRun(calls),
          );
          expect(history.find(BOLT, INTENT)).toEqual(
            expected === null ? null : { commit: expected, merge: false },
          );
          const listed = listedCommits(calls[0]?.result.stdout ?? "");
          for (const unrelated of plain) {
            expect(listed).not.toContain(unrelated);
          }
        },
      ),
      { numRuns: 12 },
    );
  });
});
