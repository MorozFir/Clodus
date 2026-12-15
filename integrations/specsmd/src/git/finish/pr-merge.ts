import { RefusalError } from "../errors.js";
import { commonGitDir } from "../suite/gate.js";
import {
  isCommitId,
  readSuiteResult,
  suiteResultPath,
} from "../suite/results.js";
import { defaultGitRun } from "../worktree/git-run.js";
import {
  DeliveryStepError,
  processError,
  runCall,
  type PrRunner,
} from "./delivery-report.js";
import { formatCommand, isGlabTool } from "./publish-plan.js";

// EN: `pr merge` of an intent: the preconditions pinned to the head SHA of the one open MR/PR (head equal to the local
// EN: and the remote topic tip, a passing suite result of that SHA, mergeable, CI gate), the merge call of `pr_tool`
// EN: and the `pr_tool` call shapes shared with `publish` (open MR/PR query).
// RU: `pr merge` интента: предусловия, привязанные к SHA вершины единственного открытого MR/PR (вершина равна локальной и
// RU: удаленной вершине topic, успешный результат набора для этого SHA, возможность слияния, шлюз CI), вызов слияния
// RU: `pr_tool` и формы вызовов `pr_tool`, общие с `publish` (запрос открытых MR/PR).

/**
 * EN: Interval between two polls of pending CI checks, in milliseconds.
 * RU: Интервал между двумя опросами незавершенных проверок CI в миллисекундах.
 */
export const CI_POLL_INTERVAL_MS = 10_000;

/**
 * EN: An open MR/PR as the list call of `pr_tool` reports it, with the gh and the glab field names unified.
 * RU: Открытый MR/PR в том виде, как его сообщает вызов списка `pr_tool`, с объединенными именами полей gh и glab.
 */
export interface OpenMergeRequest {
  readonly number: number;
  readonly url: string;
  readonly head: string;
  /** EN: `MERGEABLE` when it merges without conflicts. RU: `MERGEABLE`, если сливается без конфликтов. */
  readonly mergeable: string;
}

/**
 * EN: A `pr_tool` or git read call failed or returned output that cannot be read; the caller reports it as a failed step.
 * RU: Читающий вызов `pr_tool` или git не удался или вернул нечитаемый вывод; вызывающий сообщает о нем как об упавшем
 * RU: шаге.
 */
export class ToolReadError extends Error {
  constructor(
    readonly argv: readonly string[],
    readonly detail: string,
  ) {
    super(`${formatCommand(argv)}: ${detail}`);
    this.name = "ToolReadError";
  }
}

type Json = Record<string, unknown>;

function isRecord(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function textField(record: Json, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string") {
      return value;
    }
  }
  return undefined;
}

interface ReadOptions {
  /** EN: A non-zero exit with JSON on stdout is a result (gh `pr checks` exits 8 or 1 with JSON). RU: Ненулевой код с JSON в stdout - результат (gh `pr checks` завершается с кодом 8 или 1 и JSON). */
  readonly jsonOnFailure?: boolean;
  /** EN: True for the stderr of a non-zero exit without stdout that means "nothing". RU: Истина для stderr ненулевого кода без stdout, означающего "ничего". */
  readonly empty?: (stderr: string) => boolean;
}

// EN: Runs a reading call and parses its stdout as JSON; empty stdout of a successful call (or of a failure that
// EN: `empty` accepts) is the empty array.
// RU: Выполняет читающий вызов и разбирает его stdout как JSON; пустой stdout успешного вызова (или сбоя, который
// RU: принимает `empty`) - пустой массив.
async function readJson(
  run: PrRunner,
  argv: readonly string[],
  cwd: string,
  options: ReadOptions = {},
): Promise<unknown> {
  const call = await runCall(run, argv, cwd);
  if ("error" in call) {
    throw new ToolReadError(argv, call.error);
  }
  const { result } = call;
  const stdout = result.stdout.trim();
  if (stdout === "") {
    if (result.status === 0 || options.empty?.(result.stderr) === true) {
      return [];
    }
    throw new ToolReadError(argv, processError(result));
  }
  if (result.status !== 0 && options.jsonOnFailure !== true) {
    throw new ToolReadError(argv, processError(result));
  }
  try {
    return JSON.parse(stdout) as unknown;
  } catch {
    throw new ToolReadError(
      argv,
      `${processError(result)}: the output is not JSON`,
    );
  }
}

/**
 * EN: The list call of the open MR/PRs from `source` to `target`.
 * RU: Вызов списка открытых MR/PR из `source` в `target`.
 */
export function openListArgv(
  prTool: string,
  source: string,
  target: string,
): string[] {
  return isGlabTool(prTool)
    ? [
        prTool,
        "mr",
        "list",
        "--source-branch",
        source,
        "--target-branch",
        target,
        "--output",
        "json",
      ]
    : [
        prTool,
        "pr",
        "list",
        "--head",
        source,
        "--base",
        target,
        "--state",
        "open",
        "--json",
        "number,url,headRefOid,mergeable",
      ];
}

// EN: Mergeability of a glab record (gitlab fields first, then the gh field); anything but a clean merge is not
// EN: `MERGEABLE`.
// RU: Возможность слияния записи glab (сначала поля gitlab, затем поле gh); все, кроме чистого слияния, не `MERGEABLE`.
function glabMergeable(record: Json): string {
  if (record["has_conflicts"] === true) {
    return "CONFLICTING";
  }
  const detailed = textField(record, "detailed_merge_status");
  if (detailed !== undefined) {
    return detailed === "mergeable" ? "MERGEABLE" : detailed.toUpperCase();
  }
  const status = textField(record, "merge_status");
  if (status !== undefined) {
    return status === "can_be_merged" ? "MERGEABLE" : status.toUpperCase();
  }
  return textField(record, "mergeable") ?? "UNKNOWN";
}

function mergeRequestOf(
  raw: unknown,
  glab: boolean,
): OpenMergeRequest | undefined {
  if (!isRecord(raw)) {
    return undefined;
  }
  const number = glab ? (raw["iid"] ?? raw["number"]) : raw["number"];
  const url = glab ? textField(raw, "web_url", "url") : textField(raw, "url");
  const head = glab
    ? textField(raw, "sha", "headRefOid")
    : textField(raw, "headRefOid");
  if (
    typeof number !== "number" ||
    !Number.isInteger(number) ||
    number <= 0 ||
    url === undefined ||
    head === undefined
  ) {
    return undefined;
  }
  return {
    number,
    url,
    head,
    mergeable: glab
      ? glabMergeable(raw)
      : (textField(raw, "mergeable") ?? "UNKNOWN"),
  };
}

/**
 * EN: The open MR/PRs from `source` to `target`; a failed call or unreadable output throws `ToolReadError`.
 * RU: Открытые MR/PR из `source` в `target`; неудачный вызов или нечитаемый вывод бросает `ToolReadError`.
 */
export async function listOpenMergeRequests(
  run: PrRunner,
  prTool: string,
  source: string,
  target: string,
  cwd: string,
): Promise<OpenMergeRequest[]> {
  const argv = openListArgv(prTool, source, target);
  const raw = await readJson(run, argv, cwd);
  if (!Array.isArray(raw)) {
    throw new ToolReadError(argv, "the output is not a JSON array");
  }
  const glab = isGlabTool(prTool);
  const requests: OpenMergeRequest[] = [];
  for (const item of raw) {
    const request = mergeRequestOf(item, glab);
    if (request === undefined) {
      throw new ToolReadError(
        argv,
        "an entry lacks the MR/PR number, URL or head SHA",
      );
    }
    requests.push(request);
  }
  return requests;
}

/**
 * EN: The merge call of the MR/PR pinned to the head SHA; it never carries `--admin`, `--auto`, `--squash`, `--rebase`
 * EN: or `--delete-branch`.
 * RU: Вызов слияния MR/PR, привязанный к SHA вершины; он никогда не содержит `--admin`, `--auto`, `--squash`,
 * RU: `--rebase` или `--delete-branch`.
 */
export function mergeArgv(
  prTool: string,
  number: number,
  sha: string,
): string[] {
  return isGlabTool(prTool)
    ? [prTool, "mr", "merge", String(number), "--sha", sha, "--yes"]
    : [
        prTool,
        "pr",
        "merge",
        String(number),
        "--merge",
        "--match-head-commit",
        sha,
      ];
}

function checksArgv(prTool: string, number: number, topic: string): string[] {
  return isGlabTool(prTool)
    ? [prTool, "ci", "get", "--branch", topic, "--output", "json"]
    : [prTool, "pr", "checks", String(number), "--json", "name,state"];
}

function viewArgv(prTool: string, number: number): string[] {
  return isGlabTool(prTool)
    ? [prTool, "mr", "view", String(number), "--output", "json"]
    : [prTool, "pr", "view", String(number), "--json", "url,mergeCommit"];
}

type CheckClass = "ok" | "pending" | "failing";

interface Check {
  readonly name: string;
  readonly state: string;
  readonly kind: CheckClass;
}

const CHECK_OK = new Set(["success", "skipped", "neutral"]);
const CHECK_PENDING = new Set([
  "pending",
  "in_progress",
  "queued",
  "waiting",
  "requested",
  "expected",
]);
// EN: Job statuses of a gitlab pipeline that are read in addition to the gh states.
// RU: Статусы заданий конвейера gitlab, читаемые дополнительно к состояниям gh.
const GITLAB_OK = new Set(["manual"]);
const GITLAB_PENDING = new Set([
  "created",
  "preparing",
  "running",
  "scheduled",
  "waiting_for_resource",
]);

function classify(state: string, glab: boolean): CheckClass {
  const value = state.toLowerCase();
  if (CHECK_OK.has(value) || (glab && GITLAB_OK.has(value))) {
    return "ok";
  }
  if (CHECK_PENDING.has(value) || (glab && GITLAB_PENDING.has(value))) {
    return "pending";
  }
  return "failing";
}

// EN: Reads the checks once: gh `pr checks` (JSON also on a non-zero exit, `no checks reported` means none) or the jobs
// EN: of the latest glab pipeline of the topic branch.
// RU: Читает проверки один раз: gh `pr checks` (JSON также при ненулевом коде, `no checks reported` означает их
// RU: отсутствие) или задания последнего конвейера glab ветки topic.
async function readChecks(
  run: PrRunner,
  prTool: string,
  number: number,
  topic: string,
  cwd: string,
): Promise<Check[]> {
  const glab = isGlabTool(prTool);
  const argv = checksArgv(prTool, number, topic);
  const raw = await readJson(run, argv, cwd, {
    jsonOnFailure: true,
    empty: (stderr) => /no checks reported|no pipeline/i.test(stderr),
  });
  const entries: unknown = isRecord(raw) ? raw["jobs"] : raw;
  if (!Array.isArray(entries)) {
    throw new ToolReadError(argv, "the output holds no list of checks");
  }
  return entries.map((entry: unknown) => {
    const name = isRecord(entry) ? textField(entry, "name") : undefined;
    const state = isRecord(entry)
      ? textField(entry, "state", "status")
      : undefined;
    if (name === undefined || state === undefined) {
      throw new ToolReadError(argv, "a check lacks its name or state");
    }
    return { name, state, kind: classify(state, glab) };
  });
}

function namesOf(checks: readonly Check[]): string {
  return checks.map((check) => `${check.name} (${check.state})`).join(", ");
}

/**
 * EN: One precondition of the merge with its state; `ok` is `undefined` when it was not evaluated.
 * RU: Одно предусловие слияния с его состоянием; `ok` равно `undefined`, если оно не проверялось.
 */
export interface Precondition {
  readonly name: string;
  readonly ok: boolean | undefined;
  readonly detail: string;
}

export interface PrMergeInput {
  readonly intent: string;
  readonly root: string;
  readonly prTool: string;
  readonly remote: string;
  readonly topic: string;
  readonly target: string;
  readonly requireCi: boolean;
  readonly ciWaitMs: number;
  readonly confirm: boolean;
  readonly run: PrRunner;
  readonly sleep: (ms: number) => Promise<void>;
  readonly now: () => Date;
}

/**
 * EN: Outcome of `pr merge`: the evaluated preconditions and the merge command, and after a merge the URL and the merge
 * EN: commit (`undefined` when `pr_tool` did not report it).
 * RU: Итог `pr merge`: проверенные предусловия и команда слияния, а после слияния URL и коммит слияния (`undefined`,
 * RU: если `pr_tool` его не сообщил).
 */
export interface PrMergeOutcome {
  readonly preconditions: readonly Precondition[];
  readonly command: readonly string[];
  readonly merged: boolean;
  readonly number?: number;
  readonly url?: string;
  readonly head?: string;
  readonly mergeCommit?: string;
}

// EN: The command that re-runs the whole merge with its preconditions.
// RU: Команда, повторно запускающая все слияние с его предусловиями.
function rerunCommand(intent: string): string {
  return `aidlc-git pr merge --intent ${intent} --confirm`;
}

// EN: Collects the precondition states in order; with `--confirm` the first failure stops the command (exit 3).
// RU: Собирает состояния предусловий по порядку; с `--confirm` первый сбой останавливает команду (код 3).
class Conditions {
  readonly list: Precondition[] = [];
  // EN: URL of the one open MR/PR returned by the list call, kept for the report of a later failed read.
  // RU: URL единственного открытого MR/PR, возвращенного вызовом списка, хранится для отчета о последующем сбое чтения.
  url: string | undefined;

  constructor(private readonly confirm: boolean) {}

  pass(name: string, detail: string): void {
    this.list.push({ name, ok: true, detail });
  }

  fail(name: string, detail: string): void {
    this.list.push({ name, ok: false, detail });
    if (this.confirm) {
      throw new RefusalError(
        `pr merge refused: ${name}: ${detail}; nothing merged`,
      );
    }
  }

  skip(name: string, detail: string): void {
    this.list.push({ name, ok: undefined, detail });
  }
}

async function localTip(
  root: string,
  branch: string,
): Promise<string | undefined> {
  const result = await defaultGitRun(
    ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}^{commit}`],
    { cwd: root },
  );
  const sha = result.stdout.trim();
  return result.status === 0 && sha !== "" ? sha : undefined;
}

/**
 * EN: Object ids of the remote refs `refs` (exact names) read with `git ls-remote`; a failed call throws `ToolReadError`.
 * RU: Идентификаторы объектов удаленных ссылок `refs` (точные имена), прочитанные `git ls-remote`; неудачный вызов
 * RU: бросает `ToolReadError`.
 */
export async function remoteRefs(
  cwd: string,
  remote: string,
  refs: readonly string[],
): Promise<Map<string, string>> {
  const args = ["ls-remote", remote, ...refs];
  const result = await defaultGitRun(args, { cwd });
  if (result.status !== 0) {
    throw new ToolReadError(["git", ...args], processError(result));
  }
  const found = new Map<string, string>();
  for (const line of result.stdout.split("\n")) {
    const [oid, ref] = line.trim().split("\t");
    if (oid !== undefined && ref !== undefined && refs.includes(ref)) {
      found.set(ref, oid);
    }
  }
  return found;
}

// EN: The CI gate on the checks of the MR/PR: a failing check fails it, pending checks are polled every
// EN: `CI_POLL_INTERVAL_MS` until none is pending or `ciWaitMs` has elapsed (the dry run reads once and never waits),
// EN: and an empty check list passes only with `require_ci` false.
// RU: Шлюз CI по проверкам MR/PR: упавшая проверка проваливает его, незавершенные проверки опрашиваются каждые
// RU: `CI_POLL_INTERVAL_MS`, пока ни одна не ожидает или не прошло `ciWaitMs` (пробный запуск читает один раз и не ждет),
// RU: а пустой список проверок проходит только при `require_ci` false.
async function ciGate(
  input: PrMergeInput,
  request: OpenMergeRequest,
  conditions: Conditions,
): Promise<void> {
  const name = "CI checks";
  const start = input.now().getTime();
  for (;;) {
    const checks = await readChecks(
      input.run,
      input.prTool,
      request.number,
      input.topic,
      input.root,
    );
    const failing = checks.filter((check) => check.kind === "failing");
    if (failing.length > 0) {
      conditions.fail(name, `failing CI checks: ${namesOf(failing)}`);
      return;
    }
    const pending = checks.filter((check) => check.kind === "pending");
    if (pending.length === 0) {
      if (checks.length === 0) {
        if (input.requireCi) {
          conditions.fail(
            name,
            `MR/PR #${String(request.number)} reports no CI checks and merge_request.require_ci is true`,
          );
        } else {
          conditions.pass(
            name,
            "no CI checks reported; merge_request.require_ci is false",
          );
        }
        return;
      }
      conditions.pass(name, `all ${String(checks.length)} CI checks passed`);
      return;
    }
    const elapsed = input.now().getTime() - start;
    if (!input.confirm) {
      conditions.fail(name, `CI checks still pending: ${namesOf(pending)}`);
      return;
    }
    if (elapsed >= input.ciWaitMs) {
      conditions.fail(
        name,
        `CI checks still pending after ${String(elapsed)} ms (merge_request.ci_wait_ms ${String(input.ciWaitMs)}): ${namesOf(pending)}`,
      );
      return;
    }
    await input.sleep(CI_POLL_INTERVAL_MS);
  }
}

// EN: The preconditions in order. The dry run evaluates every one it can and marks those that depend on a failed one as
// EN: not checked; `--confirm` stops at the first failure.
// RU: Предусловия по порядку. Пробный запуск проверяет все, какие может, и отмечает зависящие от упавшего как
// RU: непроверенные; `--confirm` останавливается на первом сбое.
async function evaluate(
  input: PrMergeInput,
  conditions: Conditions,
): Promise<OpenMergeRequest | undefined> {
  const requests = await listOpenMergeRequests(
    input.run,
    input.prTool,
    input.topic,
    input.target,
    input.root,
  );
  const between = `from ${input.topic} to ${input.target}`;
  const request = requests.length === 1 ? requests[0] : undefined;
  if (request === undefined) {
    conditions.fail(
      "MR/PR",
      `exactly one open MR/PR ${between} is required, found ${String(requests.length)}`,
    );
    for (const name of ["head", "suite result", "mergeable", "CI checks"]) {
      conditions.skip(name, "not checked without exactly one open MR/PR");
    }
    return undefined;
  }
  conditions.pass(
    "MR/PR",
    `one open MR/PR ${between}: #${String(request.number)} ${request.url}`,
  );
  conditions.url = request.url;
  const head = request.head;
  const local = await localTip(input.root, input.topic);
  const remoteRef = `refs/heads/${input.topic}`;
  const remote = (await remoteRefs(input.root, input.remote, [remoteRef])).get(
    remoteRef,
  );
  if (local !== head) {
    conditions.fail(
      "head",
      `MR/PR head ${head} differs from the local tip ${local ?? "(no local branch)"} of ${input.topic}`,
    );
  } else if (remote !== head) {
    conditions.fail(
      "head",
      `MR/PR head ${head} differs from the remote tip ${remote ?? "(no remote branch)"} of ${input.remote}/${input.topic}`,
    );
  } else {
    conditions.pass(
      "head",
      `MR/PR head ${head} equals the local and the remote tip of ${input.topic}`,
    );
  }
  const commonDir = await commonGitDir(input.root);
  const suite = await readSuiteResult(commonDir, head);
  const finish = `run aidlc-git intent finish --intent ${input.intent}`;
  if (suite === undefined) {
    const where = isCommitId(head)
      ? ` in ${suiteResultPath(commonDir, head)}`
      : "";
    conditions.fail(
      "suite result",
      `no suite result for ${head}${where}; ${finish} to produce it`,
    );
  } else if (suite.status !== "passed") {
    conditions.fail(
      "suite result",
      `the suite result of ${head} is ${suite.status}, a passing result is required; ${finish}`,
    );
  } else {
    conditions.pass("suite result", `the suite passed on ${head}`);
  }
  if (request.mergeable !== "MERGEABLE") {
    conditions.fail(
      "mergeable",
      `MR/PR #${String(request.number)} is not mergeable without conflicts (mergeable: ${request.mergeable})`,
    );
  } else {
    conditions.pass(
      "mergeable",
      `MR/PR #${String(request.number)} is mergeable`,
    );
  }
  await ciGate(input, request, conditions);
  return request;
}

// EN: Turns a failed read into the report of a failed step (exit 1); the report names the MR/PR found by the list call.
// RU: Превращает неудачное чтение в отчет об упавшем шаге (код 1); отчет называет MR/PR, найденный вызовом списка.
function readFailure(
  input: PrMergeInput,
  conditions: Conditions,
  error: ToolReadError,
): DeliveryStepError {
  return new DeliveryStepError(
    "pr merge",
    {
      finished: conditions.list
        .filter((item) => item.ok === true)
        .map((item) => `${item.name}: ${item.detail}`),
      failed: formatCommand(error.argv),
      error: error.detail,
      ...(conditions.url === undefined ? {} : { url: conditions.url }),
      remaining: [rerunCommand(input.intent)],
    },
    { cause: error },
  );
}

/**
 * EN: Runs `pr merge`: evaluates the preconditions and, with `confirm`, runs the merge call once and reads the URL and
 * EN: the merge commit. A failed precondition is a refusal (exit 3) with `confirm`; a failed call is a `DeliveryStepError`
 * EN: (exit 1) whose report keeps the MR/PR open and names the remaining command.
 * RU: Выполняет `pr merge`: проверяет предусловия и с `confirm` один раз выполняет вызов слияния и читает URL и коммит
 * RU: слияния. Упавшее предусловие с `confirm` - отказ (код 3); неудачный вызов - `DeliveryStepError` (код 1), чей отчет
 * RU: оставляет MR/PR открытым и называет оставшуюся команду.
 */
export async function mergePullRequest(
  input: PrMergeInput,
): Promise<PrMergeOutcome> {
  const conditions = new Conditions(input.confirm);
  let request: OpenMergeRequest | undefined;
  try {
    request = await evaluate(input, conditions);
  } catch (error) {
    if (error instanceof ToolReadError) {
      throw readFailure(input, conditions, error);
    }
    throw error;
  }
  const command = mergeArgv(
    input.prTool,
    request?.number ?? 0,
    request?.head ?? "<head-sha>",
  );
  const shown =
    request === undefined
      ? command.map((item, index) => (index === 3 ? "<number>" : item))
      : command;
  if (!input.confirm || request === undefined) {
    return {
      preconditions: conditions.list,
      command: shown,
      merged: false,
      ...(request === undefined
        ? {}
        : { number: request.number, url: request.url, head: request.head }),
    };
  }
  const line = formatCommand(command);
  const call = await runCall(input.run, command, input.root);
  const failure =
    "error" in call
      ? call.error
      : call.result.status === 0
        ? undefined
        : processError(call.result);
  if (failure !== undefined) {
    throw new DeliveryStepError("pr merge", {
      finished: conditions.list.map((item) => `${item.name}: ${item.detail}`),
      failed: line,
      error: failure,
      url: request.url,
      remaining: [rerunCommand(input.intent)],
    });
  }
  const view = await readView(input, request.number);
  return {
    preconditions: conditions.list,
    command,
    merged: true,
    number: request.number,
    url: view.url ?? request.url,
    head: request.head,
    ...(view.mergeCommit === undefined
      ? {}
      : { mergeCommit: view.mergeCommit }),
  };
}

// EN: URL and merge commit of the merged MR/PR; a failed view leaves both unknown (the merge itself is done).
// RU: URL и коммит слияния слитого MR/PR; неудачный просмотр оставляет оба неизвестными (само слияние выполнено).
async function readView(
  input: PrMergeInput,
  number: number,
): Promise<{ url?: string; mergeCommit?: string }> {
  let raw: unknown;
  try {
    raw = await readJson(input.run, viewArgv(input.prTool, number), input.root);
  } catch (error) {
    if (error instanceof ToolReadError) {
      return {};
    }
    throw error;
  }
  if (!isRecord(raw)) {
    return {};
  }
  const url = textField(raw, "url", "web_url");
  const nested = raw["mergeCommit"];
  const mergeCommit =
    (isRecord(nested) ? textField(nested, "oid") : undefined) ??
    textField(raw, "merge_commit_sha");
  return {
    ...(url === undefined ? {} : { url }),
    ...(mergeCommit === undefined ? {} : { mergeCommit }),
  };
}
