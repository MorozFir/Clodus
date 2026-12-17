import { Buffer } from "node:buffer";
import { RECORDED_LEVELS } from "../../autonomy/decisions.js";
import { DECIDERS } from "../../autonomy/rules.js";
import { AidlcError } from "../../shared/errors.js";
import { normalizeSnippet } from "./fingerprint.js";
import {
  arr,
  bool,
  checkShape,
  child,
  enumOf,
  lit,
  num,
  obj,
  optional,
  required,
  str,
  type Shape,
  type ShapeIssue,
} from "./shape.js";
import {
  AC_VERDICTS,
  BASELINE_STATES,
  COVERAGE_VERDICTS,
  DECISIONS,
  EVIDENCE_ROLES,
  FINDINGS_SCHEMA,
  GROUNDS,
  HISTORY_EVENTS,
  LEDGER_SCHEMA,
  LENSES,
  ORIGINS,
  PREVIOUS_STATES,
  REPRO_KINDS,
  RESOLUTION_KINDS,
  ROUND_ROLE_STATES,
  SEVERITIES,
  SEVERITY_ADJUSTMENTS,
  STATUSES,
  SUPPRESSION_REASON_PATTERN,
  TERMINAL_STATUSES,
  VERDICTS,
  VERDICT_SCHEMA,
  VERIFICATION_STATUSES,
  isAtLeast,
  type Ledger,
  type Report,
  type Verdict,
} from "./types.js";
import { ROLE_ID_PATTERN } from "../verifiers/registry.js";

// EN: Validation of verifier reports, refuter verdicts and the ledger (design 8.1, 5.6, 8.3). The structural layer is
//     exactly what the published JSON Schemas express; the context layer adds checks that need the bolt or the tree.
// RU: Проверка отчетов верификаторов, вердиктов рефьютеров и журнала (дизайн 8.1, 5.6, 8.3). Структурный слой
//     совпадает с опубликованными JSON-схемами; контекстный слой добавляет проверки, которым нужны болт или дерево.

export interface ValidationIssue {
  path: string;
  message: string;
  criterion?: string;
}

export type ValidationResult<T> =
  { ok: true; value: T } | { ok: false; issues: ValidationIssue[] };

export interface ReportContext {
  bolt?: string;
  round?: number;
  // EN: Criterion references of the bolt (`<story-slug>#AC-<n>`, `#EC-<n>`); required coverage of `ac_verdicts`.
  // RU: Ссылки на критерии болта (`<story-slug>#AC-<n>`, `#EC-<n>`); обязательное покрытие `ac_verdicts`.
  criteria?: readonly string[];
  // EN: Reads a repository-relative file of the reviewed tree; `undefined` means the file does not exist.
  // RU: Читает файл дерева, относительный к репозиторию; `undefined` - файла нет.
  readFile?: (path: string) => string | undefined;
}

export interface VerdictContext {
  bolt?: string;
  round?: number;
}

const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// EN: A reporter is a role id or the gate.
// RU: Источник - идентификатор роли или гейт.
const REPORTER_PATTERN = /^(?:gate|[a-z][a-z0-9]*(?:-[a-z0-9]+)*)$/;
export const FINDING_ID_PATTERN = "^f-[0-9a-f]{12}(?:-r[0-9]+)?$";
export const FILE_PATH_PATTERN =
  "^(?!/)(?![A-Za-z]:)(?!.*\\\\)(?!(?:.*/)?\\.\\.(?:/.*)?$).+$";
const CWE = /^CWE-\d+$/;

const utf8Pattern = (source: string): RegExp => new RegExp(source, "u");
const filePath = (): Shape => str({ pattern: utf8Pattern(FILE_PATH_PATTERN) });
const findingId = (): Shape =>
  str({ pattern: utf8Pattern(FINDING_ID_PATTERN) });
const round = (): Shape => num({ integer: true, min: 1 });

// ---------------------------------------------------------------------------
// EN: Finding body.  RU: Тело замечания.
// ---------------------------------------------------------------------------

const locationShape = obj({
  file: required(filePath()),
  line_start: required(round()),
  line_end: required(round()),
  symbol: optional(str({ nullable: true, nullAs: "" }), ""),
  snippet: required(str({ pattern: /\S/ })),
});

const evidenceShape = obj({
  ref: required(str({ minLength: 1 })),
  role: optional(enumOf(EVIDENCE_ROLES)),
  note: optional(str(), ""),
});

const reproShape = obj({
  kind: required(enumOf(REPRO_KINDS)),
  language: optional(str(), ""),
  sketch: optional(str(), ""),
});

const attackShape = obj({
  attacker: required(str({ minLength: 1 })),
  gain: required(str({ minLength: 1 })),
});

const bodyFields = {
  category: required(str({ minLength: 1 })),
  rule: optional(str({ nullable: true }), null),
  title: required(str({ minLength: 1 })),
  claim: required(str({ minLength: 1 })),
  trigger: optional(str(), ""),
  impact: optional(str(), ""),
  location: required(locationShape),
  evidence: required(arr(evidenceShape, { minItems: 1 })),
  severity: required(enumOf(SEVERITIES)),
  confidence: required(num({ min: 0, max: 1 })),
  origin: required(enumOf(ORIGINS)),
  spec_ref: optional(str({ nullable: true }), null),
  repro: optional(reproShape),
  recommendation: optional(str(), ""),
  needs_decision: optional(bool, false),
  attack: optional(attackShape),
};

// EN: A report may write `attack: null` when the field does not apply (non-security roles); it is normalized away.
// RU: В отчете `attack: null` допустим, когда поле не применимо (не security-роли); нормализация его убирает.
const reportFindingShape = obj({
  ...bodyFields,
  attack: optional({ ...attackShape, nullable: true }),
});
const ledgerBodyShape = obj({
  ...bodyFields,
  evidence_mismatch: optional(bool),
});

// ---------------------------------------------------------------------------
// EN: Report.  RU: Отчет.
// ---------------------------------------------------------------------------

const reportShape = obj({
  schema: required(lit(FINDINGS_SCHEMA)),
  bolt: required(str({ pattern: KEBAB })),
  round: required(round()),
  role: required(str({ pattern: ROLE_ID_PATTERN })),
  base_commit: required(str({ minLength: 1 })),
  reviewed_tree: required(str({ minLength: 1 })),
  coverage: required(
    arr(
      obj({
        file: required(str({ minLength: 1 })),
        verdict: required(enumOf(COVERAGE_VERDICTS)),
        note: optional(str(), ""),
      }),
    ),
  ),
  ac_verdicts: optional(
    arr(
      obj({
        ref: required(str({ minLength: 1 })),
        verdict: required(enumOf(AC_VERDICTS)),
        evidence: optional(arr(str()), []),
      }),
    ),
    [],
  ),
  previous: optional(
    arr(
      obj({
        id: required(str({ minLength: 1 })),
        state: required(enumOf(PREVIOUS_STATES)),
        evidence: optional(str(), ""),
      }),
    ),
    [],
  ),
  findings: required(arr(reportFindingShape)),
  unknowns: optional(
    arr(
      obj({
        question: required(str({ minLength: 1 })),
        why_unresolved: optional(str(), ""),
      }),
    ),
    [],
  ),
});

type Raw = Record<string, unknown>;

const isRecord = (value: unknown): value is Raw =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function toValidationIssues(issues: readonly ShapeIssue[]): ValidationIssue[] {
  return issues.map(({ path, message }) => ({ path, message }));
}

// EN: Conditional rules of design 8.1 that depend on the role; they mirror `if/then` in findings.schema.json.
// RU: Условные правила дизайна 8.1, зависящие от роли; повторяют `if/then` в findings.schema.json.
function roleRules(raw: unknown, issues: ValidationIssue[]): void {
  if (!isRecord(raw)) {
    return;
  }
  const role = raw["role"];
  const findings = Array.isArray(raw["findings"])
    ? (raw["findings"] as unknown[])
    : [];
  if (role === "functional" && !Array.isArray(raw["ac_verdicts"])) {
    issues.push({
      path: "/ac_verdicts",
      message: "functional report requires ac_verdicts",
    });
  }
  findings.forEach((finding, index) => {
    if (!isRecord(finding)) {
      return;
    }
    const at = child("/findings", index);
    if (role === "security") {
      const rule = finding["rule"];
      if (typeof rule !== "string" || !CWE.test(rule)) {
        issues.push({
          path: child(at, "rule"),
          message: "security finding requires a rule like CWE-<n>",
        });
      }
      if (finding["attack"] === undefined || finding["attack"] === null) {
        issues.push({
          path: child(at, "attack"),
          message: "security finding requires attack",
        });
      }
    }
    if (role === "functional" || role === "edge-case") {
      const severity = finding["severity"];
      const needsRepro =
        typeof severity === "string" &&
        (SEVERITIES as readonly string[]).includes(severity) &&
        isAtLeast(severity as (typeof SEVERITIES)[number], "medium");
      if (needsRepro) {
        const repro = finding["repro"];
        const kind = isRecord(repro) ? repro["kind"] : undefined;
        if (kind !== "test" && kind !== "property" && kind !== "command") {
          issues.push({
            path: child(at, "repro"),
            message: "finding of severity medium or higher requires repro",
          });
        }
      }
    }
  });
}

function normalizeBodies(report: Raw): void {
  for (const finding of report["findings"] as Raw[]) {
    const location = finding["location"] as Raw;
    location["snippet"] = normalizeSnippet(location["snippet"] as string);
    if (finding["attack"] === null) {
      Reflect.deleteProperty(finding, "attack");
    }
  }
}

/**
 * EN: Structural validation (what the JSON Schema expresses) with normalization.
 * RU: Структурная проверка (то, что выражает JSON-схема) с нормализацией.
 */
export function validateReportShape(raw: unknown): ValidationResult<Report> {
  const shapeIssues: ShapeIssue[] = [];
  const value = checkShape(reportShape, raw, "", shapeIssues);
  const issues = toValidationIssues(shapeIssues);
  roleRules(raw, issues);
  if (issues.length > 0 || !isRecord(value)) {
    return { ok: false, issues };
  }
  normalizeBodies(value);
  return { ok: true, value: value as unknown as Report };
}

function linesOf(text: string): string[] {
  const lines = text.split(/\r?\n/);
  if (lines.at(-1) === "") {
    lines.pop();
  }
  return lines;
}

/**
 * EN: Full validation: structure, then the bolt context (criteria, bolt, round) and the reviewed tree (file, line
 *     range, snippet). A snippet that is not found at the cited lines keeps the finding with `evidence_mismatch`.
 * RU: Полная проверка: структура, затем контекст болта (критерии, болт, раунд) и просматриваемое дерево (файл,
 *     диапазон строк, фрагмент). Если фрагмента нет на указанных строках, замечание сохраняется с `evidence_mismatch`.
 */
export function validateReport(
  raw: unknown,
  ctx: ReportContext = {},
): ValidationResult<Report> {
  const shape = validateReportShape(raw);
  const issues: ValidationIssue[] = shape.ok ? [] : [...shape.issues];
  if (isRecord(raw)) {
    if (
      ctx.bolt !== undefined &&
      typeof raw["bolt"] === "string" &&
      raw["bolt"] !== ctx.bolt
    ) {
      issues.push({
        path: "/bolt",
        message: `expected bolt ${ctx.bolt}, got ${raw["bolt"]}`,
      });
    }
    if (
      ctx.round !== undefined &&
      typeof raw["round"] === "number" &&
      raw["round"] !== ctx.round
    ) {
      issues.push({
        path: "/round",
        message: `expected round ${String(ctx.round)}, got ${String(raw["round"])}`,
      });
    }
  }
  if (!shape.ok) {
    return { ok: false, issues };
  }
  const report = shape.value;
  if (report.role === "functional" && ctx.criteria !== undefined) {
    const covered = new Set(report.ac_verdicts.map((entry) => entry.ref));
    for (const criterion of ctx.criteria) {
      if (!covered.has(criterion)) {
        issues.push({
          path: "/ac_verdicts",
          message: `missing ac_verdicts entry for criterion ${criterion}`,
          criterion,
        });
      }
    }
  }
  report.findings.forEach((finding, index) => {
    const at = child("/findings", index);
    const { location } = finding;
    if (location.line_end < location.line_start) {
      issues.push({
        path: child(child(at, "location"), "line_end"),
        message: "line_end is before line_start",
      });
      return;
    }
    if (ctx.readFile === undefined) {
      return;
    }
    const text = ctx.readFile(location.file);
    if (text === undefined) {
      issues.push({
        path: child(child(at, "location"), "file"),
        message: `file ${location.file} does not exist in the reviewed tree`,
      });
      return;
    }
    const lines = linesOf(text);
    let inRange = true;
    if (location.line_start > lines.length) {
      issues.push({
        path: child(child(at, "location"), "line_start"),
        message: `line ${String(location.line_start)} is beyond the end of ${location.file} (${String(lines.length)} lines)`,
      });
      inRange = false;
    }
    if (location.line_end > lines.length) {
      issues.push({
        path: child(child(at, "location"), "line_end"),
        message: `line ${String(location.line_end)} is beyond the end of ${location.file} (${String(lines.length)} lines)`,
      });
      inRange = false;
    }
    if (!inRange) {
      return;
    }
    const window = normalizeSnippet(
      lines.slice(location.line_start - 1, location.line_end).join("\n"),
    );
    if (!window.includes(location.snippet)) {
      finding.evidence_mismatch = true;
      finding.confidence = Math.min(finding.confidence, 0.5);
    }
  });
  return issues.length > 0
    ? { ok: false, issues }
    : { ok: true, value: report };
}

// ---------------------------------------------------------------------------
// EN: Verdict.  RU: Вердикт.
// ---------------------------------------------------------------------------

const verdictShape = obj({
  schema: required(lit(VERDICT_SCHEMA)),
  bolt: required(str({ pattern: KEBAB })),
  round: required(round()),
  finding: required(findingId()),
  lens: required(enumOf(LENSES)),
  verdict: required(enumOf(VERDICTS)),
  grounds: optional(enumOf(GROUNDS), "other"),
  evidence: optional(
    arr(
      obj({ ref: required(str({ minLength: 1 })), note: optional(str(), "") }),
    ),
    [],
  ),
  severity_adjustment: optional(enumOf(SEVERITY_ADJUSTMENTS), "none"),
  rationale: optional(str(), ""),
});

export function validateVerdict(
  raw: unknown,
  ctx: VerdictContext = {},
): ValidationResult<Verdict> {
  const shapeIssues: ShapeIssue[] = [];
  const value = checkShape(verdictShape, raw, "", shapeIssues);
  const issues = toValidationIssues(shapeIssues);
  if (isRecord(raw)) {
    if (
      ctx.bolt !== undefined &&
      typeof raw["bolt"] === "string" &&
      raw["bolt"] !== ctx.bolt
    ) {
      issues.push({
        path: "/bolt",
        message: `expected bolt ${ctx.bolt}, got ${raw["bolt"]}`,
      });
    }
    if (
      ctx.round !== undefined &&
      typeof raw["round"] === "number" &&
      raw["round"] !== ctx.round
    ) {
      issues.push({
        path: "/round",
        message: `expected round ${String(ctx.round)}, got ${String(raw["round"])}`,
      });
    }
  }
  if (issues.length > 0 || value === undefined) {
    return { ok: false, issues };
  }
  return { ok: true, value: value as Verdict };
}

// ---------------------------------------------------------------------------
// EN: Ledger.  RU: Журнал.
// ---------------------------------------------------------------------------

const ledgerFindingShape = obj({
  id: required(findingId()),
  fingerprint: required(str({ pattern: /^[0-9a-f]{64}$/ })),
  group: required(str({ pattern: /^[0-9a-f]{12}$/ })),
  reporters: required(arr(str({ pattern: REPORTER_PATTERN }), { minItems: 1 })),
  first_round: required(round()),
  last_seen_round: required(round()),
  baseline_state: required(enumOf(BASELINE_STATES)),
  status: required(enumOf(STATUSES)),
  verification: required(
    obj({
      status: required(enumOf(VERIFICATION_STATUSES)),
      votes: required(
        arr(
          obj({
            lens: required(enumOf(LENSES)),
            verdict: required(enumOf(VERDICTS)),
            ref: required(str({ minLength: 1 })),
          }),
        ),
      ),
    }),
  ),
  severity: required(enumOf(SEVERITIES)),
  severity_reported: required(enumOf(SEVERITIES)),
  confidence: required(num({ min: 0, max: 1 })),
  load_bearing: required(bool),
  needs_decision: required(bool),
  advisory: required(bool),
  fix_attempts: required(num({ integer: true, min: 0 })),
  repro_tests: required(arr(str({ minLength: 1 }))),
  regression_of: required(str({ nullable: true })),
  resolution: required(
    obj(
      {
        kind: required(enumOf(RESOLUTION_KINDS)),
        round: required(round()),
        by: required(str({ minLength: 1 })),
        rationale: optional(str(), ""),
        follow_up: optional(str(), ""),
        decided_by: optional(enumOf(DECIDERS)),
        level: optional(enumOf(RECORDED_LEVELS)),
        rule: optional(str({ minLength: 1 })),
      },
      { nullable: true },
    ),
  ),
  report: required(ledgerBodyShape),
  history: required(
    arr(
      obj({
        at: required(str({ minLength: 1 })),
        round: required(round()),
        event: required(enumOf(HISTORY_EVENTS)),
        detail: optional(str()),
      }),
    ),
  ),
});

const ledgerShape = obj({
  schema: required(lit(LEDGER_SCHEMA)),
  bolt: required(str({ pattern: KEBAB })),
  rounds: required(
    arr(
      obj({
        round: required(round()),
        roles: required(
          obj(
            {
              security: optional(enumOf(ROUND_ROLE_STATES)),
              functional: optional(enumOf(ROUND_ROLE_STATES)),
              "edge-case": optional(enumOf(ROUND_ROLE_STATES)),
            },
            {
              extra: {
                key: ROLE_ID_PATTERN,
                shape: enumOf(ROUND_ROLE_STATES),
              },
            },
          ),
        ),
        decision: optional(enumOf(DECISIONS)),
        reasons: optional(arr(str({ minLength: 1 }))),
        load_bearing_open: optional(num({ integer: true, min: 0 })),
        oscillation: optional(arr(str({ minLength: 1 }))),
      }),
    ),
  ),
  findings: required(arr(ledgerFindingShape)),
  suppressed: required(
    arr(
      obj({
        fingerprint: required(str({ minLength: 1 })),
        round: required(round()),
        reason: required(str({ pattern: SUPPRESSION_REASON_PATTERN })),
      }),
    ),
  ),
});

export function validateLedger(raw: unknown): ValidationResult<Ledger> {
  const shapeIssues: ShapeIssue[] = [];
  const value = checkShape(ledgerShape, raw, "", shapeIssues);
  const issues = toValidationIssues(shapeIssues);
  if (issues.length === 0 && isRecord(value)) {
    const findings = value["findings"] as {
      id: string;
      status: string;
      resolution: unknown;
    }[];
    const seen = new Set<string>();
    findings.forEach((finding, index) => {
      const at = child("/findings", index);
      if (seen.has(finding.id)) {
        issues.push({
          path: child(at, "id"),
          message: `duplicate finding id ${finding.id}`,
        });
      }
      seen.add(finding.id);
      const terminal = (TERMINAL_STATUSES as readonly string[]).includes(
        finding.status,
      );
      if (terminal !== (finding.resolution !== null)) {
        issues.push({
          path: child(at, "resolution"),
          message: terminal
            ? "terminal finding requires a resolution"
            : "OPEN finding must not have a resolution",
        });
      }
    });
  }
  if (issues.length > 0 || value === undefined) {
    return { ok: false, issues };
  }
  return { ok: true, value: value as unknown as Ledger };
}

// ---------------------------------------------------------------------------
// EN: JSON text with a byte offset for syntax errors.  RU: JSON-текст со смещением в байтах для синтаксических ошибок.
// ---------------------------------------------------------------------------

export class JsonParseError extends AidlcError {
  readonly offset: number;

  constructor(
    message: string,
    offset: number,
    options: { cause?: unknown } = {},
  ) {
    super("json-parse", message, options);
    this.offset = offset;
  }
}

class SyntaxAt extends Error {
  readonly at: number;
  constructor(at: number, reason: string) {
    super(reason);
    this.at = at;
  }
}

// EN: Finds the first syntax error of a JSON text; the engine's own messages carry no stable position.
// RU: Находит первую синтаксическую ошибку JSON-текста; сообщения движка не содержат стабильной позиции.
class JsonScanner {
  private i = 0;

  constructor(private readonly text: string) {}

  scan(): void {
    this.skip();
    this.value();
    this.skip();
    if (this.i < this.text.length) {
      throw new SyntaxAt(this.i, "unexpected character after the value");
    }
  }

  private skip(): void {
    while (
      " \t\n\r".includes(this.text[this.i] ?? "x") &&
      this.i < this.text.length
    ) {
      this.i += 1;
    }
  }

  private expect(char: string): void {
    if (this.text[this.i] !== char) {
      throw new SyntaxAt(
        this.i,
        this.i >= this.text.length
          ? "unexpected end of input"
          : `expected ${char}`,
      );
    }
    this.i += 1;
  }

  private value(): void {
    const char = this.text[this.i];
    if (char === "{") {
      this.object();
    } else if (char === "[") {
      this.array();
    } else if (char === '"') {
      this.string();
    } else if (char === "t") {
      this.word("true");
    } else if (char === "f") {
      this.word("false");
    } else if (char === "n") {
      this.word("null");
    } else if (
      char === "-" ||
      (char !== undefined && char >= "0" && char <= "9")
    ) {
      this.number();
    } else {
      throw new SyntaxAt(
        this.i,
        this.i >= this.text.length
          ? "unexpected end of input"
          : "unexpected character",
      );
    }
  }

  private word(word: string): void {
    for (const letter of word) {
      this.expect(letter);
    }
  }

  private digits(): void {
    const start = this.i;
    while (
      (this.text[this.i] ?? "x") >= "0" &&
      (this.text[this.i] ?? "x") <= "9"
    ) {
      this.i += 1;
    }
    if (this.i === start) {
      throw new SyntaxAt(
        this.i,
        this.i >= this.text.length
          ? "unexpected end of input"
          : "expected a digit",
      );
    }
  }

  private number(): void {
    if (this.text[this.i] === "-") {
      this.i += 1;
    }
    if (this.text[this.i] === "0") {
      this.i += 1;
    } else {
      this.digits();
    }
    if (this.text[this.i] === ".") {
      this.i += 1;
      this.digits();
    }
    if (this.text[this.i] === "e" || this.text[this.i] === "E") {
      this.i += 1;
      if (this.text[this.i] === "+" || this.text[this.i] === "-") {
        this.i += 1;
      }
      this.digits();
    }
  }

  private string(): void {
    this.expect('"');
    for (;;) {
      const char = this.text[this.i];
      if (char === undefined) {
        throw new SyntaxAt(this.text.length, "unterminated string");
      }
      if (char === '"') {
        this.i += 1;
        return;
      }
      if (char < " ") {
        throw new SyntaxAt(this.i, "control character in string");
      }
      if (char === "\\") {
        this.i += 1;
        const escape = this.text[this.i];
        if (escape !== undefined && '"\\/bfnrt'.includes(escape)) {
          this.i += 1;
        } else if (escape === "u") {
          this.i += 1;
          for (let k = 0; k < 4; k += 1) {
            if (!/[0-9a-fA-F]/.test(this.text[this.i] ?? "")) {
              throw new SyntaxAt(this.i, "invalid unicode escape");
            }
            this.i += 1;
          }
        } else {
          throw new SyntaxAt(this.i, "invalid escape");
        }
      } else {
        this.i += 1;
      }
    }
  }

  private array(): void {
    this.expect("[");
    this.skip();
    if (this.text[this.i] === "]") {
      this.i += 1;
      return;
    }
    for (;;) {
      this.skip();
      this.value();
      this.skip();
      if (this.text[this.i] === ",") {
        this.i += 1;
        continue;
      }
      this.expect("]");
      return;
    }
  }

  private object(): void {
    this.expect("{");
    this.skip();
    if (this.text[this.i] === "}") {
      this.i += 1;
      return;
    }
    for (;;) {
      this.skip();
      this.string();
      this.skip();
      this.expect(":");
      this.skip();
      this.value();
      this.skip();
      if (this.text[this.i] === ",") {
        this.i += 1;
        continue;
      }
      this.expect("}");
      return;
    }
  }
}

/**
 * EN: Parses JSON text; a syntax error is reported with its byte offset.
 * RU: Разбирает JSON-текст; синтаксическая ошибка сообщается со смещением в байтах.
 */
export function parseJsonText(text: string, source = "input"): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch (cause) {
    let charOffset = 0;
    let reason = "invalid JSON";
    try {
      new JsonScanner(text).scan();
    } catch (found) {
      if (found instanceof SyntaxAt) {
        charOffset = found.at;
        reason = found.message;
      }
    }
    const offset = Buffer.byteLength(text.slice(0, charOffset), "utf8");
    throw new JsonParseError(
      `${source}: ${reason} at byte ${String(offset)}`,
      offset,
      { cause },
    );
  }
}
