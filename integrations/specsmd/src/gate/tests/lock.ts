// EN: Test lock, additive-only epochs, tamper detection, special-casing signal (design 4.13).
// RU: Блокировка тестов, эпохи только с добавлением, обнаружение подмены, сигнал подгонки (п. 4.13 дизайна).
import { mkdir, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { AidlcError, GitError } from "../../shared/errors.js";
import { exec } from "../../shared/exec.js";
import { GATE_EXIT } from "../../shared/exit-codes.js";
import { writeAtomic } from "../../shared/fs-atomic.js";
import { sha256Hex } from "../../shared/hash.js";
import { canonicalJson } from "./canonical-json.js";
import { goSubtestNames, packageDynamicRuns } from "./go-subtests.js";
import { listTestNames } from "./list-tests.js";
import { isRecord, Shape } from "./shape.js";
import {
  countCatchAllHandlers,
  extractLiterals,
  maxTolerance,
  conditionalTestNames,
  scanTestFile,
} from "./test-scan.js";
import type {
  EffectiveConfig,
  GateReport,
  LockAmendment,
  LockedFile,
  NamesSource,
  GateSignal,
  SpecialCasingSignal,
  TamperResult,
  TestLock,
} from "./types.js";
import { listWorktreeFiles } from "./worktree.js";
import { join } from "node:path";

/**
 * EN: The lock cannot be created: red gate not passed or the epoch is not additive. Exit code 3.
 * RU: Блокировку нельзя создать: красные ворота не пройдены или эпоха не является только добавлением. Код 3.
 */
export class LockRefusedError extends AidlcError {
  readonly violations: readonly string[];

  constructor(message: string, violations: readonly string[]) {
    super("lock-refused", `${message}: ${violations.join("; ")}`, {
      exitCode: GATE_EXIT.FAIL,
    });
    this.violations = violations;
  }
}

/**
 * EN: The lock file is missing, unreadable or invalid, so it was changed outside the gate. Exit code 4.
 * RU: Файл блокировки отсутствует, нечитаем или неверен, значит изменен вне ворот. Код 4.
 */
export class LockInvalidError extends AidlcError {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super("lock-invalid", message, { exitCode: GATE_EXIT.TAMPER, ...options });
  }
}

export interface CreateLockOptions {
  readonly cwd: string;
  readonly bolt: string;
  readonly config: EffectiveConfig;
  readonly redReport: GateReport;
  readonly previous?: TestLock;
  readonly findings?: readonly string[];
  readonly amendment?: {
    readonly conflict: string;
    readonly approved_by: string;
    readonly files: readonly string[];
  };
  readonly now?: () => Date;
  /** EN: Timeout of the list command in milliseconds. RU: Таймаут команды перечня в миллисекундах. */
  readonly timeoutMs?: number;
  /** EN: Receives every warning of the lock (fallback to the scan, source transitions). RU: Получает каждое предупреждение блокировки (возврат к разбору, смена источника). */
  readonly onWarning?: (message: string) => void;
}

export interface CreateUpstreamLockOptions {
  readonly cwd: string;
  readonly bolt: string;
  readonly config: EffectiveConfig;
  readonly previous: TestLock;
  /** EN: The ref as given. RU: Ссылка в заданном виде. */
  readonly ref: string;
  /** EN: The resolved full object id. RU: Разрешенный полный идентификатор объекта. */
  readonly commit: string;
  readonly approvedBy: string;
  /** EN: The base commit of the bolt; a removed file must exist there. RU: Базовый коммит болта; удаленный файл должен в нем существовать. */
  readonly baseCommit?: string;
  readonly now?: () => Date;
  readonly timeoutMs?: number;
  readonly onWarning?: (message: string) => void;
}

const SCANNED = /\.(?:ts|tsx|js|jsx|mjs|cjs|go)$/;

function isScanned(path: string): boolean {
  return SCANNED.test(path) && !/(^|\/)testdata\//.test(path);
}

/**
 * EN: Hash, test names, assertion and skip counts of every work tree file that matches `test_globs`. Names of a file
 * EN: present in `listed` come from the runner; any other file is scanned statically.
 * RU: Хеш, имена тестов, число утверждений и пропусков каждого файла рабочего дерева, подходящего под `test_globs`.
 * RU: Имена файла из `listed` взяты у средства запуска; остальные файлы разбираются статически.
 * EN: When `conditionalNames` is given it receives the names of conditionally skipped tests (`skipIf`/`runIf`) found by the static scan of every scanned file (not written to the lock).
 * RU: Если задан `conditionalNames`, он получает имена условно пропускаемых тестов (`skipIf`/`runIf`), найденные статическим разбором каждого разбираемого файла (в блокировку не пишутся).
 */
export async function snapshotTestFiles(
  cwd: string,
  config: EffectiveConfig,
  listed?: ReadonlyMap<string, readonly string[]>,
  conditionalNames?: Map<string, readonly string[]>,
  previous?: TestLock,
): Promise<Record<string, LockedFile>> {
  const profile = config.profile_config;
  const result: Record<string, LockedFile> = {};
  for (const path of await listWorktreeFiles(cwd, profile.test_globs)) {
    const bytes = await readFile(join(cwd, path));
    const scan = isScanned(path)
      ? scanTestFile(path, bytes.toString("utf8"), profile)
      : { tests: [], assertions: 0, skip_markers: 0, unresolved_titles: 0 };
    const conditional = isScanned(path)
      ? conditionalTestNames(path, bytes.toString("utf8"))
      : [];
    if (conditionalNames !== undefined && isScanned(path)) {
      conditionalNames.set(path, conditional);
    }
    // EN: A file absent from a successful runner listing whose scanned tests are all conditionally skipped is a runner-listed file with no listed tests.
    // RU: Файл, отсутствующий в успешном списке средства запуска, все найденные тесты которого пропускаются условно, - это файл из списка без перечисленных тестов.
    // EN: A file the previous epoch locked as `scan` stays scanned, so the additive check compares names.
    // RU: Файл, записанный в предыдущей эпохе как `scan`, остается разобранным, чтобы проверка добавления сравнивала имена.
    const before = previous?.files[path];
    const isAllConditional =
      listed !== undefined &&
      !listed.has(path) &&
      (before === undefined || namesSourceOf(before) !== "scan") &&
      scan.tests.length > 0 &&
      scan.tests.every((name) => conditional.includes(name));
    const runnerNames = isAllConditional ? [] : listed?.get(path);
    result[path] =
      runnerNames === undefined
        ? {
            sha256: sha256Hex(bytes),
            tests: scan.tests,
            assertions: scan.assertions,
            skip_markers: scan.skip_markers,
            names_source: "scan",
            unresolved_titles: scan.unresolved_titles,
          }
        : {
            sha256: sha256Hex(bytes),
            tests: [...new Set(runnerNames)].sort(),
            assertions: scan.assertions,
            skip_markers: scan.skip_markers,
            names_source: "runner",
            unresolved_titles: 0,
          };
  }
  return result;
}

/**
 * EN: Name source of a locked file; locks written before the runner-listed names are `scan`.
 * RU: Источник имен файла в блокировке; блокировки, записанные до имен из списка средства запуска, имеют источник `scan`.
 */
export function namesSourceOf(file: LockedFile): NamesSource {
  return file.names_source ?? "scan";
}

/**
 * EN: Unresolved title count of a locked file; absent means 0.
 * RU: Число нераспознанных названий файла в блокировке; отсутствие означает 0.
 */
export function unresolvedTitlesOf(file: LockedFile): number {
  return file.unresolved_titles ?? 0;
}

function sourceTransitions(
  previous: TestLock,
  files: Record<string, LockedFile>,
): { file: string; from: NamesSource; to: NamesSource }[] {
  const result: { file: string; from: NamesSource; to: NamesSource }[] = [];
  for (const [file, before] of Object.entries(previous.files)) {
    const after = files[file];
    if (after !== undefined && namesSourceOf(before) !== namesSourceOf(after)) {
      result.push({
        file,
        from: namesSourceOf(before),
        to: namesSourceOf(after),
      });
    }
  }
  return result.sort((a, b) =>
    a.file < b.file ? -1 : a.file > b.file ? 1 : 0,
  );
}

function unchangedNameChanges(
  previous: TestLock,
  files: Record<string, LockedFile>,
): string[] {
  const result: string[] = [];
  for (const [path, before] of Object.entries(previous.files)) {
    const after = files[path];
    if (
      after !== undefined &&
      after.sha256 === before.sha256 &&
      canonicalJson([...before.tests].sort()) !==
        canonicalJson([...after.tests].sort())
    ) {
      result.push(path);
    }
  }
  return result.sort();
}

function additiveViolations(
  previous: TestLock,
  files: Record<string, LockedFile>,
  conditionalNames: ReadonlyMap<string, readonly string[]>,
): { file: string; message: string }[] {
  const violations: { file: string; message: string }[] = [];
  for (const [path, before] of Object.entries(previous.files)) {
    const after = files[path];
    if (after === undefined) {
      violations.push({ file: path, message: `${path}: locked file removed` });
      continue;
    }
    // EN: Names of different sources are not comparable: a source change skips the name check only.
    // RU: Имена из разных источников несопоставимы: смена источника пропускает только проверку имен.
    // EN: Names of a byte-identical file are not compared: only the way they are read can have changed.
    // RU: Имена побайтно совпадающего файла не сравниваются: могло измениться только их чтение.
    const changed = before.sha256 !== after.sha256;
    const comparable =
      namesSourceOf(before) === namesSourceOf(after) && changed;
    // EN: A changed file that lost its runner names cannot be compared: refuse unless an amendment covers it.
    // RU: Измененный файл, потерявший имена от средства запуска, не сравнить: отказ, если поправка его не покрывает.
    if (
      changed &&
      namesSourceOf(before) === "runner" &&
      namesSourceOf(after) === "scan"
    ) {
      violations.push({
        file: path,
        message: `${path}: names source changed from runner to scan on a changed file; test names cannot be compared`,
      });
    }
    // EN: A runner list omits conditionally skipped tests: an omitted name is exempt only when the static scan of the new content records it as `skipIf`/`runIf`; any other omission is a removal.
    // RU: Список средства запуска не содержит условно пропущенные тесты: пропущенное имя допустимо, только если статический разбор нового содержимого относит его к `skipIf`/`runIf`; любое другое пропавшее имя считается удалением.
    const exempt =
      namesSourceOf(after) === "runner"
        ? (conditionalNames.get(path) ?? [])
        : [];
    for (const test of comparable ? before.tests : []) {
      if (!after.tests.includes(test) && !exempt.includes(test)) {
        violations.push({
          file: path,
          message: `${path}: test removed "${test}"`,
        });
      }
    }
    if (after.assertions < before.assertions) {
      violations.push({
        file: path,
        message: `${path}: assertions decreased from ${String(before.assertions)} to ${String(after.assertions)}`,
      });
    }
    if (after.skip_markers > before.skip_markers) {
      violations.push({
        file: path,
        message: `${path}: skip markers increased from ${String(before.skip_markers)} to ${String(after.skip_markers)}`,
      });
    }
  }
  return violations;
}

/**
 * EN: Replaces the scanned names of Go test files that contain dynamic `t.Run` calls with the names of a
 * EN: `go test -json` run; a file whose names cannot be obtained keeps the scan and counts its dynamic calls.
 * RU: Заменяет разобранные имена файлов Go-тестов с динамическими вызовами `t.Run` именами из запуска
 * RU: `go test -json`; файл, имена которого получить нельзя, сохраняет разбор и считает свои динамические вызовы.
 */
async function applyGoSubtestNames(
  options: Pick<CreateLockOptions, "cwd" | "config" | "timeoutMs">,
  files: Record<string, LockedFile>,
  warn: (message: string) => void,
): Promise<void> {
  const contents = new Map<string, string>();
  for (const path of Object.keys(files)) {
    if (path.endsWith(".go") && isScanned(path)) {
      contents.set(path, await readFile(join(options.cwd, path), "utf8"));
    }
  }
  const dynamic = packageDynamicRuns(contents);
  if (dynamic.size === 0) {
    return;
  }
  const outcomes = await goSubtestNames({
    cwd: options.cwd,
    profile: options.config.profile_config,
    files: contents,
    ...(options.timeoutMs === undefined
      ? {}
      : { timeoutMs: options.timeoutMs }),
  });
  for (const [path, runs] of dynamic) {
    const entry = files[path];
    const outcome = outcomes.get(path);
    if (entry === undefined) {
      continue;
    }
    if (outcome?.ok === true) {
      const kept = entry.tests.filter(
        (name) => !runs.functions.includes(name.split("/")[0] ?? ""),
      );
      files[path] = {
        ...entry,
        tests: [...new Set([...kept, ...outcome.names])].sort(),
        names_source: "runner",
        unresolved_titles: 0,
      };
    } else {
      files[path] = {
        ...entry,
        names_source: "scan",
        unresolved_titles: runs.calls,
      };
      warn(
        `${path}: Go subtest names come from the static scan: ${outcome?.reason ?? "no result"}`,
      );
    }
  }
}

/**
 * EN: Snapshot of the work tree test files with runner-listed names (static scan as the fallback) and the names of conditionally skipped tests.
 * RU: Снимок файлов тестов рабочего дерева с именами от средства запуска (при сбое - статический разбор) и именами условно пропускаемых тестов.
 */
async function currentSnapshot(
  options: Pick<CreateLockOptions, "cwd" | "config" | "timeoutMs">,
  previous: TestLock | undefined,
  warn: (message: string) => void,
): Promise<{
  files: Record<string, LockedFile>;
  conditionalNames: Map<string, readonly string[]>;
}> {
  const listing = await listTestNames({
    cwd: options.cwd,
    profile: options.config.profile_config,
    ...(options.timeoutMs === undefined
      ? {}
      : { timeoutMs: options.timeoutMs }),
  });
  if (!listing.ok) {
    warn(`test names come from the static scan: ${listing.reason}`);
  }
  const conditionalNames = new Map<string, readonly string[]>();
  const files = await snapshotTestFiles(
    options.cwd,
    options.config,
    listing.ok ? listing.files : undefined,
    conditionalNames,
    previous,
  );
  if (options.config.profile_config.report_format === "go-test-json") {
    await applyGoSubtestNames(options, files, warn);
  }
  return { files, conditionalNames };
}

/**
 * EN: Creates epoch 1, or the next epoch when `previous` is given. Later epochs are additive-only unless an approved amendment covers the file.
 * RU: Создает эпоху 1 или следующую эпоху при заданном `previous`. Последующие эпохи только добавляют, если файл не покрыт утвержденной поправкой.
 */
export async function createLock(
  options: CreateLockOptions,
): Promise<TestLock> {
  const { redReport, previous } = options;
  if (redReport.gate !== "red" || !redReport.ok) {
    throw new LockRefusedError("cannot lock tests", [
      "the red gate has not passed",
    ]);
  }
  if (previous !== undefined && previous.bolt !== options.bolt) {
    throw new LockRefusedError("cannot lock tests", [
      `previous lock belongs to bolt ${previous.bolt}`,
    ]);
  }
  const warn = options.onWarning ?? (() => undefined);
  const { files, conditionalNames } = await currentSnapshot(
    options,
    previous,
    warn,
  );
  const created = (options.now ?? (() => new Date()))().toISOString();
  const base = {
    schema: "aidlc-test-lock/v1" as const,
    bolt: options.bolt,
    created,
    test_globs: options.config.profile_config.test_globs,
    files,
  };
  if (previous === undefined) {
    return { ...base, epoch: 1, amendments: [] };
  }
  const transitions = sourceTransitions(previous, files);
  for (const transition of transitions) {
    if (transition.from === "runner") {
      warn(
        `${transition.file}: names source changed from runner to scan; test names are not compared`,
      );
    }
  }
  const nameChanges = unchangedNameChanges(previous, files);
  for (const file of nameChanges) {
    warn(
      `${file}: file is unchanged but its test names differ from the lock; names are not compared`,
    );
  }
  const nameChangeEntry =
    nameChanges.length === 0 ? {} : { unchanged_name_changes: nameChanges };
  const covered = new Set(options.amendment?.files ?? []);
  const violations = additiveViolations(previous, files, conditionalNames)
    .filter((violation) => !covered.has(violation.file))
    .map((violation) => violation.message);
  if (violations.length > 0) {
    throw new LockRefusedError("lock is not additive", violations);
  }
  const epoch = previous.epoch + 1;
  let entry: LockAmendment;
  if (options.amendment !== undefined) {
    entry = {
      epoch,
      kind: "amendment",
      conflict: options.amendment.conflict,
      approved_by: options.amendment.approved_by,
      files: [...options.amendment.files].sort(),
      ...(transitions.length === 0 ? {} : { source_transitions: transitions }),
      ...nameChangeEntry,
    };
  } else {
    const findings =
      options.findings ??
      redReport.classifications
        ?.map((item) => item.finding)
        .filter((finding): finding is string => finding !== null) ??
      [];
    entry = {
      epoch,
      kind: "extension",
      findings: [...new Set(findings)].sort(),
      files: Object.keys(files)
        .filter((path) => previous.files[path]?.sha256 !== files[path]?.sha256)
        .sort(),
      ...(transitions.length === 0 ? {} : { source_transitions: transitions }),
      ...nameChangeEntry,
    };
  }
  return { ...base, epoch, amendments: [...previous.amendments, entry] };
}

const GIT_ENV = {
  GIT_OPTIONAL_LOCKS: "0",
  GIT_TERMINAL_PROMPT: "0",
  LC_ALL: "C",
};

/**
 * EN: Whether `path` names an entry in the tree of `commit`; any git failure other than absence is thrown with its stderr.
 * RU: Есть ли `path` в дереве `commit`; любой сбой git, кроме отсутствия, выбрасывается вместе с его stderr.
 */
async function existsAt(
  options: CreateUpstreamLockOptions,
  commit: string,
  path: string,
): Promise<boolean> {
  const result = await exec(["git", "ls-tree", commit, "--", path], {
    cwd: options.cwd,
    env: GIT_ENV,
    ...(options.timeoutMs === undefined
      ? {}
      : { timeoutMs: options.timeoutMs }),
  });
  if (result.status !== 0) {
    throw new GitError(
      ["git", "ls-tree", commit, "--", path],
      result.status,
      result.stderr,
    );
  }
  return result.stdout.trim() !== "";
}

/**
 * EN: Whether the history of `commit` contains a commit that touches `path`; any git failure is thrown.
 * RU: Есть ли в истории `commit` коммит, затрагивающий `path`; любой сбой git выбрасывается.
 */
async function inHistory(
  options: CreateUpstreamLockOptions,
  path: string,
): Promise<boolean> {
  const argv = ["git", "log", "-1", "--format=%H", options.commit, "--", path];
  const result = await exec(argv, {
    cwd: options.cwd,
    env: GIT_ENV,
    ...(options.timeoutMs === undefined
      ? {}
      : { timeoutMs: options.timeoutMs }),
  });
  if (result.status !== 0) {
    throw new GitError(argv, result.status, result.stderr);
  }
  return result.stdout.trim() !== "";
}

/**
 * EN: Whether a removed file is known: it exists at the base commit, at the commit of an earlier `upstream` entry that lists it, or in the history of the ref.
 * RU: Известен ли удаленный файл: он есть в базовом коммите, в коммите более раннего элемента `upstream`, который его перечисляет, или в истории ссылки.
 */
async function existedBefore(
  options: CreateUpstreamLockOptions,
  previous: TestLock,
  baseCommit: string,
  path: string,
): Promise<boolean> {
  if (await existsAt(options, baseCommit, path)) {
    return true;
  }
  for (const entry of previous.amendments) {
    if (
      entry.kind === "upstream" &&
      entry.commit !== undefined &&
      entry.files.includes(path) &&
      (await existsAt(options, entry.commit, path))
    ) {
      return true;
    }
  }
  return inHistory(options, path);
}

/**
 * EN: Bytes of `path` in the commit, or `null` when the commit has no such file; other git failures are thrown.
 * RU: Байты `path` в коммите либо `null`, если в коммите нет такого файла; прочие сбои git выбрасываются.
 */
async function blobAt(
  options: CreateUpstreamLockOptions,
  path: string,
): Promise<Buffer | null> {
  if (!(await existsAt(options, options.commit, path))) {
    return null;
  }
  const result = await exec(
    ["git", "cat-file", "blob", `${options.commit}:${path}`],
    {
      cwd: options.cwd,
      env: GIT_ENV,
      ...(options.timeoutMs === undefined
        ? {}
        : { timeoutMs: options.timeoutMs }),
    },
  );
  if (result.status !== 0) {
    throw new GitError(
      ["git", "cat-file", "blob", `${options.commit}:${path}`],
      result.status,
      result.stderr,
    );
  }
  return result.stdoutBytes;
}

/**
 * EN: Creates the next epoch of kind `upstream` for the test files that a merge of `ref` added, changed or removed.
 * EN: An added or removed file must match the commit exactly; a modified file must match it or pass the additive check.
 * RU: Создает следующую эпоху вида `upstream` для файлов тестов, которые слияние `ref` добавило, изменило или удалило.
 * RU: Добавленный или удаленный файл должен точно совпадать с коммитом; измененный - совпадать с ним или пройти проверку добавления.
 */
export async function createUpstreamLock(
  options: CreateUpstreamLockOptions,
): Promise<TestLock> {
  const { previous } = options;
  if (previous.bolt !== options.bolt) {
    throw new LockRefusedError("cannot re-lock tests", [
      `previous lock belongs to bolt ${previous.bolt}`,
    ]);
  }
  const warn = options.onWarning ?? (() => undefined);
  const { files, conditionalNames } = await currentSnapshot(
    options,
    previous,
    warn,
  );
  const added = Object.keys(files).filter((path) => !(path in previous.files));
  const removed = Object.keys(previous.files).filter(
    (path) => !(path in files),
  );
  const modified = Object.keys(files).filter(
    (path) =>
      path in previous.files &&
      previous.files[path]?.sha256 !== files[path]?.sha256,
  );
  const changed = [...added, ...removed, ...modified].sort();
  if (changed.length === 0) {
    throw new LockRefusedError("cannot re-lock tests", [
      `nothing to re-lock: no test file differs from epoch ${String(previous.epoch)}`,
    ]);
  }
  const additive = additiveViolations(previous, files, conditionalNames);
  const refused: string[] = [];
  for (const path of changed) {
    const blob = await blobAt(options, path);
    const entry = files[path];
    if (removed.includes(path)) {
      if (blob !== null) {
        refused.push(`${path}: removed file is present in ${options.ref}`);
      } else if (
        options.baseCommit !== undefined &&
        !(await existedBefore(options, previous, options.baseCommit, path))
      ) {
        refused.push(
          `${path}: removed file does not exist at the base commit ${options.baseCommit}`,
        );
      }
    } else if (added.includes(path)) {
      if (blob === null) {
        refused.push(`${path}: added file is absent from ${options.ref}`);
      } else if (entry !== undefined && sha256Hex(blob) !== entry.sha256) {
        refused.push(`${path}: added file differs from ${options.ref}`);
      }
    } else if (
      blob === null ||
      (entry !== undefined && sha256Hex(blob) !== entry.sha256)
    ) {
      // EN: A hand-merged file is accepted when it is additive against the previous epoch.
      // RU: Файл, слитый вручную, принимается, если он только добавляет относительно предыдущей эпохи.
      refused.push(
        ...additive
          .filter((item) => item.file === path)
          .map((item) => item.message),
      );
    }
  }
  if (refused.length > 0) {
    throw new LockRefusedError("upstream lock refused", refused);
  }
  const transitions = sourceTransitions(previous, files);
  for (const transition of transitions) {
    if (transition.from === "runner") {
      warn(
        `${transition.file}: names source changed from runner to scan; test names are not compared`,
      );
    }
  }
  const nameChanges = unchangedNameChanges(previous, files);
  for (const file of nameChanges) {
    warn(
      `${file}: file is unchanged but its test names differ from the lock; names are not compared`,
    );
  }
  const epoch = previous.epoch + 1;
  const entry: LockAmendment = {
    epoch,
    kind: "upstream",
    ref: options.ref,
    commit: options.commit,
    approved_by: options.approvedBy,
    files: changed,
    ...(transitions.length === 0 ? {} : { source_transitions: transitions }),
    ...(nameChanges.length === 0
      ? {}
      : { unchanged_name_changes: nameChanges }),
  };
  return {
    schema: "aidlc-test-lock/v1",
    bolt: options.bolt,
    epoch,
    created: (options.now ?? (() => new Date()))().toISOString(),
    test_globs: options.config.profile_config.test_globs,
    files,
    amendments: [...previous.amendments, entry],
  };
}

/**
 * EN: Compares the current hashes of all files matching the lock globs with the lock.
 * RU: Сравнивает текущие хеши всех файлов, подходящих под шаблоны блокировки, с блокировкой.
 */
export async function checkTamper(
  cwd: string,
  lock: TestLock,
): Promise<TamperResult> {
  const current = new Map<string, string>();
  for (const path of await listWorktreeFiles(cwd, lock.test_globs)) {
    current.set(path, sha256Hex(await readFile(join(cwd, path))));
  }
  const modified: string[] = [];
  const removed: string[] = [];
  for (const [path, locked] of Object.entries(lock.files)) {
    const hash = current.get(path);
    if (hash === undefined) {
      removed.push(path);
    } else if (hash !== locked.sha256) {
      modified.push(path);
    }
  }
  const added = [...current.keys()].filter((path) => !(path in lock.files));
  return {
    ok: modified.length + removed.length + added.length === 0,
    modified: modified.sort(),
    added: added.sort(),
    removed: removed.sort(),
  };
}

/**
 * EN: Test literals (strings and long numbers) copied into added production lines; a signal, never a failure.
 * RU: Литералы тестов (строки и длинные числа), скопированные в добавленные строки продукта; сигнал, а не отказ.
 */
export function findSpecialCasing(input: {
  testFiles: ReadonlyMap<string, string>;
  addedProductionLines: ReadonlyMap<string, readonly string[]>;
}): SpecialCasingSignal[] {
  const signals: SpecialCasingSignal[] = [];
  for (const [testFile, content] of input.testFiles) {
    const literals = extractLiterals(content);
    for (const [productionFile, lines] of input.addedProductionLines) {
      for (const literal of literals) {
        if (lines.some((line) => line.includes(literal))) {
          signals.push({
            kind: "special-casing",
            literal,
            test_file: testFile,
            production_file: productionFile,
          });
        }
      }
    }
  }
  const key = (signal: SpecialCasingSignal): string =>
    [signal.production_file, signal.test_file, signal.literal].join("\0");
  return signals.sort((a, b) =>
    key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0,
  );
}

/**
 * EN: Signals about the test files themselves, compared with their content at the base commit (`null`: the file is new):
 * EN: more catch-all handlers than before, and a numeric tolerance wider than before. A signal, never a failure.
 * RU: Сигналы о самих файлах тестов относительно их содержимого в базовом коммите (`null`: файл новый):
 * RU: обработчиков-ловушек больше, чем раньше, и числовой допуск шире прежнего. Сигнал, а не отказ.
 */
export function findTestFileSignals(
  files: ReadonlyMap<
    string,
    { readonly current: string; readonly base: string | null }
  >,
): GateSignal[] {
  const signals: GateSignal[] = [];
  for (const [testFile, { current, base }] of files) {
    const before = base === null ? 0 : countCatchAllHandlers(testFile, base);
    const after = countCatchAllHandlers(testFile, current);
    if (after > before) {
      signals.push({
        kind: "catch-all-handler",
        test_file: testFile,
        before,
        after,
      });
    }
    const wasTolerance = base === null ? null : maxTolerance(testFile, base);
    const isTolerance = maxTolerance(testFile, current);
    if (
      wasTolerance !== null &&
      isTolerance !== null &&
      isTolerance > wasTolerance
    ) {
      signals.push({
        kind: "widened-tolerance",
        test_file: testFile,
        before: wasTolerance,
        after: isTolerance,
      });
    }
  }
  return signals;
}

/**
 * EN: Returns the list of problems; an empty list means the lock matches the schema.
 * RU: Возвращает список проблем; пустой список означает соответствие схеме.
 */
export function validateTestLock(value: unknown): string[] {
  const shape = new Shape();
  const lock = shape.object(value, "$", [
    "schema",
    "bolt",
    "epoch",
    "created",
    "test_globs",
    "files",
    "amendments",
  ]);
  if (lock === null) {
    return shape.issues;
  }
  shape.required(
    lock,
    ["schema", "bolt", "epoch", "created", "test_globs", "files", "amendments"],
    "$",
  );
  shape.oneOf(lock.schema, "schema", ["aidlc-test-lock/v1"]);
  shape.string(lock.bolt, "bolt");
  shape.integer(lock.epoch, "epoch", 1);
  shape.string(lock.created, "created");
  shape.strings(lock.test_globs, "test_globs");
  const files = shape.object(
    lock.files,
    "files",
    isRecord(lock.files) ? Object.keys(lock.files) : [],
  );
  if (files !== null) {
    for (const [path, entry] of Object.entries(files)) {
      const file = shape.object(entry, `files.${path}`, [
        "sha256",
        "tests",
        "assertions",
        "skip_markers",
        "names_source",
        "unresolved_titles",
      ]);
      if (file !== null) {
        shape.required(
          file,
          ["sha256", "tests", "assertions", "skip_markers"],
          `files.${path}`,
        );
        shape.string(file.sha256, `files.${path}.sha256`, /^[0-9a-f]{64}$/);
        shape.strings(file.tests, `files.${path}.tests`);
        shape.integer(file.assertions, `files.${path}.assertions`, 0);
        shape.integer(file.skip_markers, `files.${path}.skip_markers`, 0);
        if (file.names_source !== undefined) {
          shape.oneOf(file.names_source, `files.${path}.names_source`, [
            "runner",
            "scan",
          ]);
        }
        if (file.unresolved_titles !== undefined) {
          shape.integer(
            file.unresolved_titles,
            `files.${path}.unresolved_titles`,
            0,
          );
        }
      }
    }
  }
  shape.array(lock.amendments, "amendments", (item, path) => {
    const entry = shape.object(item, path, [
      "epoch",
      "kind",
      "findings",
      "conflict",
      "approved_by",
      "files",
      "source_transitions",
      "unchanged_name_changes",
      "ref",
      "commit",
    ]);
    if (entry !== null) {
      shape.required(entry, ["epoch", "kind", "files"], path);
      shape.integer(entry.epoch, `${path}.epoch`, 2);
      shape.oneOf(entry.kind, `${path}.kind`, [
        "extension",
        "amendment",
        "upstream",
      ]);
      if (entry.kind === "upstream") {
        shape.required(entry, ["ref", "commit", "approved_by"], path);
        shape.string(entry.ref, `${path}.ref`);
        shape.string(entry.commit, `${path}.commit`);
        shape.string(entry.approved_by, `${path}.approved_by`);
      }
      shape.strings(entry.files, `${path}.files`);
      if (entry.findings !== undefined) {
        shape.strings(entry.findings, `${path}.findings`);
      }
      if (entry.unchanged_name_changes !== undefined) {
        shape.strings(
          entry.unchanged_name_changes,
          `${path}.unchanged_name_changes`,
        );
      }
      if (entry.source_transitions !== undefined) {
        shape.array(
          entry.source_transitions,
          `${path}.source_transitions`,
          (transition, transitionPath) => {
            const item = shape.object(transition, transitionPath, [
              "file",
              "from",
              "to",
            ]);
            if (item !== null) {
              shape.required(item, ["file", "from", "to"], transitionPath);
              shape.string(item.file, `${transitionPath}.file`);
              shape.oneOf(item.from, `${transitionPath}.from`, [
                "runner",
                "scan",
              ]);
              shape.oneOf(item.to, `${transitionPath}.to`, ["runner", "scan"]);
            }
          },
        );
      }
    }
  });
  return shape.issues;
}

/**
 * EN: Validates and atomically writes the lock as canonical JSON.
 * RU: Проверяет и атомарно записывает блокировку как каноничный JSON.
 */
export async function writeLock(path: string, lock: TestLock): Promise<void> {
  const issues = validateTestLock(lock);
  if (issues.length > 0) {
    throw new LockInvalidError(`invalid test lock: ${issues.join("; ")}`);
  }
  await mkdir(dirname(path), { recursive: true });
  await writeAtomic(path, canonicalJson(lock));
}

/**
 * EN: Reads and validates the lock; any problem means the file was changed outside the gate.
 * RU: Читает и проверяет блокировку; любая проблема означает изменение файла вне ворот.
 */
export async function readLock(path: string): Promise<TestLock> {
  let value: unknown;
  try {
    value = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    throw new LockInvalidError(`cannot read test lock ${path}`, {
      cause: error,
    });
  }
  const issues = validateTestLock(value);
  if (issues.length > 0) {
    throw new LockInvalidError(
      `invalid test lock ${path}: ${issues.join("; ")}`,
    );
  }
  return value as TestLock;
}
