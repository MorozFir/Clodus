// EN: Test lock, additive-only epochs, tamper detection, special-casing signal (design 4.13).
// RU: Блокировка тестов, эпохи только с добавлением, обнаружение подмены, сигнал подгонки (п. 4.13 дизайна).
import { mkdir, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { AidlcError } from "../../shared/errors.js";
import { GATE_EXIT } from "../../shared/exit-codes.js";
import { writeAtomic } from "../../shared/fs-atomic.js";
import { sha256Hex } from "../../shared/hash.js";
import { canonicalJson } from "./canonical-json.js";
import { isRecord, Shape } from "./shape.js";
import {
  countCatchAllHandlers,
  extractLiterals,
  maxTolerance,
  scanTestFile,
} from "./test-scan.js";
import type {
  EffectiveConfig,
  GateReport,
  LockAmendment,
  LockedFile,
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
}

const SCANNED = /\.(?:ts|tsx|js|jsx|mjs|cjs|go)$/;

function isScanned(path: string): boolean {
  return SCANNED.test(path) && !/(^|\/)testdata\//.test(path);
}

/**
 * EN: Hash, test names, assertion and skip counts of every work tree file that matches `test_globs`.
 * RU: Хеш, имена тестов, число утверждений и пропусков каждого файла рабочего дерева, подходящего под `test_globs`.
 */
export async function snapshotTestFiles(
  cwd: string,
  config: EffectiveConfig,
): Promise<Record<string, LockedFile>> {
  const profile = config.profile_config;
  const result: Record<string, LockedFile> = {};
  for (const path of await listWorktreeFiles(cwd, profile.test_globs)) {
    const bytes = await readFile(join(cwd, path));
    const scan = isScanned(path)
      ? scanTestFile(path, bytes.toString("utf8"), profile)
      : { tests: [], assertions: 0, skip_markers: 0 };
    result[path] = {
      sha256: sha256Hex(bytes),
      tests: scan.tests,
      assertions: scan.assertions,
      skip_markers: scan.skip_markers,
    };
  }
  return result;
}

function additiveViolations(
  previous: TestLock,
  files: Record<string, LockedFile>,
): { file: string; message: string }[] {
  const violations: { file: string; message: string }[] = [];
  for (const [path, before] of Object.entries(previous.files)) {
    const after = files[path];
    if (after === undefined) {
      violations.push({ file: path, message: `${path}: locked file removed` });
      continue;
    }
    for (const test of before.tests) {
      if (!after.tests.includes(test)) {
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
  const files = await snapshotTestFiles(options.cwd, options.config);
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
  const covered = new Set(options.amendment?.files ?? []);
  const violations = additiveViolations(previous, files)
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
    };
  }
  return { ...base, epoch, amendments: [...previous.amendments, entry] };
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
    ]);
    if (entry !== null) {
      shape.required(entry, ["epoch", "kind", "files"], path);
      shape.integer(entry.epoch, `${path}.epoch`, 2);
      shape.oneOf(entry.kind, `${path}.kind`, ["extension", "amendment"]);
      shape.strings(entry.files, `${path}.files`);
      if (entry.findings !== undefined) {
        shape.strings(entry.findings, `${path}.findings`);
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
