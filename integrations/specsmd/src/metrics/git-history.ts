// EN: Read-only access to the commit history: revision resolution and the commit list.
// RU: Доступ только для чтения к истории коммитов: разрешение ревизий и список коммитов.
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { exec } from "../shared/exec.js";
import { UsageError } from "../shared/errors.js";
import { MetricsRefusalError } from "./errors.js";

export interface LogCommit {
  readonly sha: string;
  /** EN: Number of parents; 2 and more is a merge. RU: Число родителей; 2 и более - слияние. */
  readonly parents: number;
  readonly subject: string;
  /** EN: Value of the `Bolt:` trailer, `null` without one. RU: Значение трейлера `Bolt:`, `null`, если его нет. */
  readonly bolt: string | null;
}

// EN: Deterministic environment of every git call; no prompt, no optional lock, C locale.
// RU: Детерминированное окружение каждого вызова git; без запросов, без необязательной блокировки, локаль C.
const GIT_ENV: Readonly<Record<string, string>> = {
  GIT_OPTIONAL_LOCKS: "0",
  GIT_TERMINAL_PROMPT: "0",
  LC_ALL: "C",
};

const FIELD = "\u001f";
const RECORD = "\u001e";

async function git(
  cwd: string,
  args: readonly string[],
): Promise<{ status: number | null; stdout: string; stderr: string }> {
  const { status, stdout, stderr } = await exec(["git", ...args], {
    cwd,
    env: GIT_ENV,
  });
  return { status, stdout, stderr };
}

function assertRevision(rev: string): void {
  if (rev === "" || rev.startsWith("-")) {
    throw new UsageError(`invalid revision "${rev}"`);
  }
}

/**
 * EN: Absolute path of the work tree root that contains `cwd`.
 * RU: Абсолютный путь корня рабочего дерева, содержащего `cwd`.
 */
export async function workTreeRoot(cwd: string): Promise<string> {
  const result = await git(cwd, ["rev-parse", "--show-toplevel"]);
  if (result.status !== 0) {
    throw new MetricsRefusalError(
      `${cwd} is not inside a git work tree: ${result.stderr.trim()}`,
    );
  }
  return result.stdout.trim();
}

/**
 * EN: Commit id of a revision; a revision that does not resolve to a commit is refused (exit 3) and named.
 * RU: Идентификатор коммита ревизии; ревизия, не разрешающаяся в коммит, отклоняется (код 3) с ее названием.
 */
export async function resolveCommit(cwd: string, rev: string): Promise<string> {
  assertRevision(rev);
  const result = await git(cwd, [
    "rev-parse",
    "--verify",
    "--quiet",
    `${rev}^{commit}`,
  ]);
  if (result.status !== 0 || result.stdout.trim() === "") {
    throw new MetricsRefusalError(
      `revision ${rev} does not resolve to a commit`,
    );
  }
  return result.stdout.trim();
}

// EN: Refuses a range of a shallow clone that reaches a commit listed in `<git-dir>/shallow`: the history behind that
// EN: commit is missing. A range that reaches none of them is complete and is measured.
// RU: Отклоняет диапазон поверхностного клона, достигающий коммита из `<git-dir>/shallow`: история за этим коммитом
// RU: отсутствует. Диапазон, не достигающий ни одного из них, полон и измеряется.
async function assertRangeComplete(
  cwd: string,
  expression: string,
  named: string,
): Promise<void> {
  const shallow = await git(cwd, ["rev-parse", "--is-shallow-repository"]);
  if (shallow.status !== 0 || shallow.stdout.trim() !== "true") {
    return;
  }
  const incomplete = (reason: string): MetricsRefusalError =>
    new MetricsRefusalError(
      `history of ${named} is incomplete: the repository is a shallow clone and ${reason}`,
    );
  const located = await git(cwd, ["rev-parse", "--git-path", "shallow"]);
  const reachable = await git(cwd, ["rev-list", expression, "--"]);
  if (located.status !== 0 || reachable.status !== 0) {
    throw incomplete("its shallow commits cannot be determined");
  }
  let boundary: string;
  try {
    boundary = await readFile(resolve(cwd, located.stdout.trim()), "utf8");
  } catch {
    throw incomplete("its shallow commits cannot be read");
  }
  const shallowCommits = new Set(
    boundary.split("\n").filter((line) => line.trim() !== ""),
  );
  const reached = reachable.stdout
    .split("\n")
    .find((sha) => shallowCommits.has(sha));
  if (reached !== undefined) {
    throw incomplete(`the range reaches the shallow commit ${reached}`);
  }
}

/**
 * EN: Commits reachable from the revision expression (a commit or `<from>..<to>` of resolved ids), newest first.
 * RU: Коммиты, достижимые из выражения ревизии (коммит или `<from>..<to>` разрешенных идентификаторов), новые первыми.
 */
export async function readLog(
  cwd: string,
  expression: string,
  named: string,
): Promise<LogCommit[]> {
  assertRevision(expression);
  await assertRangeComplete(cwd, expression, named);
  const result = await git(cwd, [
    "log",
    `--format=%H${FIELD}%P${FIELD}%s${FIELD}%(trailers:key=Bolt,valueonly,separator=%x20)${RECORD}`,
    expression,
    "--",
  ]);
  if (result.status !== 0) {
    throw new MetricsRefusalError(
      `history of ${named} cannot be read: ${result.stderr.trim()}`,
    );
  }
  return result.stdout
    .split(RECORD)
    .map((chunk) => chunk.replace(/^\n/, ""))
    .filter((chunk) => chunk !== "")
    .map((chunk) => {
      const [sha = "", parents = "", subject = "", trailer = ""] =
        chunk.split(FIELD);
      return {
        sha,
        parents: parents.split(" ").filter((item) => item !== "").length,
        subject,
        bolt:
          trailer.trim() === ""
            ? null
            : (trailer.trim().split(/\s+/)[0] ?? null),
      };
    });
}
