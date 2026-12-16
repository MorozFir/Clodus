// EN: Harness of the end-to-end tests: a temporary git repository with a tiny TypeScript module, the built launchers
// EN: (`aidlc-gate`, `aidlc-hook`), the project hook wiring from `.claude/settings.json` and the project
// EN: `memory-bank/verification.yaml`. Role outputs are scripted JSON; nothing touches the network.
// EN: Time budget: every scenario runs real `vitest` processes of the workspace toolchain. A scenario takes 5-25 s on an
// EN: idle machine; the limit of 120 s (`SCENARIO_TIMEOUT_MS`) leaves room for running next to the whole test suite
// EN: (measured: up to 60 s under full load). Raise it through `AIDLC_E2E_TIMEOUT_MS` on a slower machine.
// RU: Бюджет времени: каждый сценарий запускает настоящие процессы `vitest` из инструментов рабочей области. Сценарий
// RU: занимает 5-25 с на свободной машине; лимит 120 с (`SCENARIO_TIMEOUT_MS`) оставляет запас для запуска рядом со
// RU: всем набором тестов (измерено: до 60 с при полной нагрузке). На более медленной машине увеличивается через
// RU: `AIDLC_E2E_TIMEOUT_MS`.
import { spawn, spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  PACKAGE_ROOT,
  REPOSITORY_ROOT,
  gitSync,
  gitTestEnv,
  makeExecutable,
  makeRepo,
  writeFiles,
} from "../../src/shared/test-helpers.js";
import { makeFinding } from "../../src/gate/ledger/test-helpers.js";
import { SELECTION_BLOCK } from "../../src/shared/test-helpers.js";
import type { FindingBody, Role } from "../../src/gate/ledger/types.js";
import type { LoopState } from "../../src/gate/loop/types.js";

export const SCENARIO_TIMEOUT_MS = Number(
  process.env["AIDLC_E2E_TIMEOUT_MS"] ?? 120_000,
);

export const BOLT = "chunker-splitting";
export const V = `memory-bank/bolts/${BOLT}/verification`;
export const PACKAGE_DIR = "integrations/specsmd";
export const SRC_FILE = `${PACKAGE_DIR}/src/chunk.ts`;
export const TEST_FILE = `${PACKAGE_DIR}/src/chunk.test.ts`;
export const T_SPLIT = `${TEST_FILE}::splits by heading`;
export const T_JOIN = `${TEST_FILE}::joins parts`;
export const T_EMPTY = `${TEST_FILE}::empty text has no parts`;
export const T_HASHTAG = `${TEST_FILE}::a hashtag is not a heading`;
export const T_INDENT = `${TEST_FILE}::an indented heading starts a part`;
export const SETTINGS_PATH = join(REPOSITORY_ROOT, ".claude", "settings.json");
export const VERIFICATION_PATH = join(
  REPOSITORY_ROOT,
  "memory-bank",
  "verification.yaml",
);

// ---------------------------------------------------------------------------
// EN: Built entry points. RU: Собранные точки входа.
// ---------------------------------------------------------------------------

const DIST = join(PACKAGE_ROOT, "dist");

function newestMtime(dir: string, accept: (name: string) => boolean): number {
  let newest = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      newest = Math.max(newest, newestMtime(path, accept));
    } else if (accept(entry.name)) {
      newest = Math.max(newest, statSync(path).mtimeMs);
    }
  }
  return newest;
}

function signatureOf(dir: string): string {
  const entries: string[] = [];
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) {
        walk(path);
      } else {
        const info = statSync(path);
        entries.push(`${path}:${String(info.size)}:${String(info.mtimeMs)}`);
      }
    }
  };
  walk(dir);
  return entries.sort().join("\n");
}

let snapshot: string | undefined;

/**
 * EN: A private copy of `dist/` (with `node_modules` of the workspace next to it), so that a concurrent rebuild does not
 * EN: change the code under test. The build is refreshed first when a source file is newer than the build.
 * RU: Приватная копия `dist/` (рядом с `node_modules` рабочей области), чтобы параллельная пересборка не меняла
 * RU: проверяемый код. Сборка обновляется, если исходный файл новее сборки.
 */
export function builtDist(): string {
  if (snapshot !== undefined) {
    return snapshot;
  }
  const entry = join(DIST, "bin", "aidlc-gate.js");
  const built = existsSync(entry) ? statSync(entry).mtimeMs : 0;
  const sources = newestMtime(
    join(PACKAGE_ROOT, "src"),
    (name) =>
      name.endsWith(".ts") &&
      !name.endsWith(".test.ts") &&
      name !== "test-helpers.ts",
  );
  if (built === 0 || sources > built) {
    const tsc = join(
      REPOSITORY_ROOT,
      "node_modules",
      "typescript",
      "bin",
      "tsc",
    );
    const build = spawnSync(
      process.execPath,
      [tsc, "-p", "tsconfig.build.json"],
      {
        cwd: PACKAGE_ROOT,
        encoding: "utf8",
      },
    );
    if (build.status !== 0) {
      throw new Error(`build failed: ${build.stdout}${build.stderr}`);
    }
  }
  // EN: Not a per-test temporary directory: the copy lives as long as the worker process.
  // RU: Не временный каталог теста: копия живет столько же, сколько процесс-воркер.
  const root = mkdtempSync(join(tmpdir(), "aidlc-e2e-dist-"));
  process.on("exit", () => {
    rmSync(root, { recursive: true, force: true });
  });
  // EN: Another test file may rebuild `dist/` while it is copied: the copy is accepted only when the listing, sizes and
  // EN: modification times of `dist/` are the same before and after it.
  // RU: Другой файл тестов может пересобирать `dist/` во время копирования: копия принимается, только если перечень,
  // RU: размеры и времена изменения `dist/` до и после копирования совпадают.
  for (let attempt = 1; ; attempt += 1) {
    const before = signatureOf(DIST);
    rmSync(join(root, "dist"), { recursive: true, force: true });
    cpSync(DIST, join(root, "dist"), { recursive: true });
    if (signatureOf(DIST) === before) {
      break;
    }
    if (attempt === 20) {
      throw new Error("dist/ keeps changing: it cannot be copied");
    }
    spawnSync("sleep", ["0.3"]);
  }
  writeFileSync(join(root, "package.json"), '{"type":"module"}\n');
  symlinkSync(
    join(REPOSITORY_ROOT, "node_modules"),
    join(root, "node_modules"),
  );
  snapshot = join(root, "dist");
  return snapshot;
}

// ---------------------------------------------------------------------------
// EN: Processes. RU: Процессы.
// ---------------------------------------------------------------------------

export interface Run {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
  // EN: Last JSON object of stdout (gate `--json` result or hook document), `{}` when none.
  // RU: Последний JSON-объект stdout (результат `--json` ворот или документ хука), `{}` если его нет.
  readonly json: Record<string, unknown>;
}

function lastJson(stdout: string): Record<string, unknown> {
  const line = stdout
    .trim()
    .split("\n")
    .filter((item) => item !== "")
    .at(-1);
  if (line === undefined) {
    return {};
  }
  try {
    return JSON.parse(line) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function runProcess(
  file: string,
  args: readonly string[],
  options: { cwd: string; env: NodeJS.ProcessEnv; input?: string },
): Promise<Run> {
  return new Promise((resolve, reject) => {
    const child = spawn(file, [...args], {
      cwd: options.cwd,
      env: options.env,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      resolve({ code: code ?? -1, stdout, stderr, json: lastJson(stdout) });
    });
    child.stdin.on("error", () => undefined);
    child.stdin.end(options.input ?? "");
  });
}

/**
 * EN: The registered hook command lines of one event, read from `.claude/settings.json`.
 * RU: Зарегистрированные командные строки хуков одного события из `.claude/settings.json`.
 */
export function settingsCommand(event: string, entry: string): string {
  const settings = JSON.parse(readFileSync(SETTINGS_PATH, "utf8")) as {
    hooks?: Record<
      string,
      { matcher?: string; hooks: { type: string; command: string }[] }[]
    >;
  };
  const commands = [
    ...new Set(
      (settings.hooks?.[event] ?? [])
        .flatMap((group) => group.hooks)
        .map((hook) => hook.command)
        .filter((command) => command.endsWith(` ${entry}`)),
    ),
  ];
  const [command] = commands;
  if (command === undefined || commands.length !== 1) {
    throw new Error(
      `.claude/settings.json: no single ${event} command for ${entry}`,
    );
  }
  return command;
}

// ---------------------------------------------------------------------------
// EN: Fixture project. RU: Проект-фикстура.
// ---------------------------------------------------------------------------

const NOT_IMPLEMENTED = `export class NotImplementedError extends Error {
  override name = "NotImplementedError";
}

export function split(text: string): string[] {
  throw new NotImplementedError(\`split of \${text.length} characters\`);
}

export function join(parts: string[]): string {
  throw new NotImplementedError(\`join of \${parts.length} parts\`);
}
`;

// EN: First implementation: correct for headings, but returns one empty part for an empty text.
// RU: Первая реализация: верна для заголовков, но для пустого текста возвращает одну пустую часть.
export const IMPL_V1 = `export function split(text: string): string[] {
  const parts: string[] = [];
  for (const line of text.split(/(?<=\\n)/)) {
    if (line.startsWith("#") || parts.length === 0) {
      parts.push(line);
    } else {
      parts[parts.length - 1] += line;
    }
  }
  return parts;
}

export function join(parts: string[]): string {
  return parts.join("");
}
`;

// EN: Later implementations, each fixing one scripted finding: V2 the empty text, V3 also a `#` without a space
// EN: (not a heading), V4 also a heading indented by up to three spaces.
// RU: Следующие реализации, каждая исправляет одно заданное замечание: V2 - пустой текст, V3 - еще `#` без пробела
// RU: (не заголовок), V4 - еще заголовок с отступом до трех пробелов.
export const IMPL_V2 = IMPL_V1.replace(
  "  const parts: string[] = [];\n",
  '  if (text === "") {\n    return [];\n  }\n  const parts: string[] = [];\n',
);
export const IMPL_V3 = IMPL_V2.replace(
  'line.startsWith("#")',
  "/^#{1,6} /.test(line)",
);
export const IMPL_V4 = IMPL_V3.replace(
  "/^#{1,6} /.test(line)",
  "/^ {0,3}#{1,6} /.test(line)",
);

export const TESTS_BASE = `import { expect, it } from "vitest";
import { join, split } from "./chunk";

it("splits by heading", () => {
  expect(split("# a\\nx\\n# b\\ny\\n")).toEqual(["# a\\nx\\n", "# b\\ny\\n"]);
  expect(split("plain\\n# b\\n")).toEqual(["plain\\n", "# b\\n"]);
});

it("joins parts", () => {
  expect(join(["# a\\nx\\n", "# b\\ny\\n"])).toBe("# a\\nx\\n# b\\ny\\n");
});
`;

export const TEST_EMPTY = `
it("empty text has no parts", () => {
  expect(split("")).toEqual([]);
});
`;

export const TEST_HASHTAG = `
it("a hashtag is not a heading", () => {
  expect(split("a\\n#tag\\n")).toEqual(["a\\n#tag\\n"]);
});
`;

export const TEST_INDENT = `
it("an indented heading starts a part", () => {
  expect(split("a\\n  # h\\nx\\n")).toEqual(["a\\n", "  # h\\nx\\n"]);
});
`;

export const PLAN_BASE = `criteria:
  "chunking#AC-1": { tests: ["${T_SPLIT}"] }
  "chunking#AC-2": { tests: ["${T_JOIN}"] }
  "chunking#EC-1": { manual: "needs a 2 GB file" }`;

const LEAN_OVERRIDE = `  stability_runs: 1
  profiles:
    ts:
      commands:
        build: null
        typecheck: null
        lint: null
        coverage: null
        list: null
`;

const GITIGNORE = "node_modules\nintegrations/specsmd/dist\ncoverage\n";

export interface FixtureOptions {
  // EN: Edit the YAML text of the project config before it is written to the fixture.
  // RU: Правка YAML-текста конфигурации проекта перед записью в фикстуру.
  readonly config?: (text: string) => string;
  // EN: Leave `dist/` out of the fixture (the launcher then runs its fail-closed rule).
  // RU: Не создавать `dist/` в фикстуре (launcher тогда применяет правило fail-closed).
  readonly withoutDist?: boolean;
  // EN: Lean gates through a bolt override (`verification:` in `bolt.md`): one stability re-run and no build, typecheck,
  // EN: lint or coverage command. Scenarios about the loop mechanics use it to stay within the time budget; `clean-pass`
  // EN: runs the full pipeline of the project config.
  // RU: Облегченные ворота через переопределение болта (`verification:` в `bolt.md`): один повторный запуск и без
  // RU: команд сборки, проверки типов, линтера и покрытия. Сценарии о механике цикла используют их ради бюджета
  // RU: времени; `clean-pass` выполняет полный конвейер конфигурации проекта.
  readonly lean?: boolean;
}

export class Fixture {
  readonly root: string;

  private constructor(root: string) {
    this.root = root;
  }

  static create(options: FixtureOptions = {}): Fixture {
    const config = readFileSync(VERIFICATION_PATH, "utf8");
    const root = makeRepo({
      ".gitignore": GITIGNORE,
      "package.json": `${JSON.stringify({ name: "fixture", private: true, workspaces: [PACKAGE_DIR] })}\n`,
      [`${PACKAGE_DIR}/package.json`]: `${JSON.stringify({
        name: "@fixture/chunker",
        private: true,
        scripts: {
          build: 'node -e "process.exit(0)"',
          typecheck: 'node -e "process.exit(0)"',
          lint: 'node -e "process.exit(0)"',
        },
      })}\n`,
      [SRC_FILE]: NOT_IMPLEMENTED,
      "memory-bank/verification.yaml": options.config?.(config) ?? config,
      [`memory-bank/bolts/${BOLT}/bolt.md`]: `---\nid: ${BOLT}\nstatus: in-progress\ntype: tdd-verified-construction-bolt\n${SELECTION_BLOCK}${options.lean === true ? LEAN_OVERRIDE : ""}---\n\n# Bolt\n`,
      "docs/guide.md": "guide\n",
    });
    const bin = join(root, PACKAGE_DIR, "bin");
    mkdirSync(bin, { recursive: true });
    for (const name of ["aidlc-gate", "aidlc-hook"]) {
      writeFileSync(
        join(bin, name),
        readFileSync(join(PACKAGE_ROOT, "bin", name)),
      );
      makeExecutable(join(bin, name));
    }
    symlinkSync(
      join(REPOSITORY_ROOT, "node_modules"),
      join(root, "node_modules"),
    );
    if (options.withoutDist !== true) {
      symlinkSync(builtDist(), join(root, PACKAGE_DIR, "dist"));
    }
    gitSync(root, "add", "-A");
    gitSync(root, "commit", "-q", "-m", "fixture");
    return new Fixture(root);
  }

  // -------------------------------------------------------------------------
  // EN: Files and git. RU: Файлы и git.
  // -------------------------------------------------------------------------

  write(files: Record<string, string>): void {
    writeFiles(this.root, files);
  }

  read(path: string): string {
    return readFileSync(join(this.root, path), "utf8");
  }

  readJson(path: string): Record<string, unknown> {
    return JSON.parse(this.read(path)) as Record<string, unknown>;
  }

  exists(path: string): boolean {
    return existsSync(join(this.root, path));
  }

  remove(path: string): void {
    rmSync(join(this.root, path), { recursive: true, force: true });
  }

  git(...args: string[]): string {
    return gitSync(this.root, ...args);
  }

  state(): LoopState {
    return this.readJson(`${V}/state.json`) as unknown as LoopState;
  }

  ledger(): { findings: LedgerEntry[]; rounds: Record<string, unknown>[] } {
    return this.readJson(`${V}/findings.json`) as unknown as {
      findings: LedgerEntry[];
      rounds: Record<string, unknown>[];
    };
  }

  /** EN: The ledger entry of a finding. RU: Запись журнала о замечании. */
  entry(id: string): LedgerEntry {
    const found = this.ledger().findings.find((item) => item.id === id);
    if (found === undefined) {
      throw new Error(`finding ${id} not found`);
    }
    return found;
  }

  /** EN: Id of the finding with this title. RU: Идентификатор замечания с этим заголовком. */
  idOf(title: string): string {
    const found = this.ledger().findings.find(
      (item) => item.report.title === title,
    );
    if (found === undefined) {
      throw new Error(`finding "${title}" not found`);
    }
    return found.id;
  }

  // -------------------------------------------------------------------------
  // EN: aidlc-gate and aidlc-hook as separate processes. RU: aidlc-gate и aidlc-hook отдельными процессами.
  // -------------------------------------------------------------------------

  private env(extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
    return {
      ...gitTestEnv(),
      CLAUDE_PROJECT_DIR: this.root,
      AIDLC_GATE_LOCK_TIMEOUT_MS: "20000",
      ...extra,
    };
  }

  /** EN: Runs `aidlc-gate <args> --json` through its launcher. RU: Запускает `aidlc-gate <args> --json` через launcher. */
  gate(...argv: string[]): Promise<Run> {
    return runProcess(
      join(this.root, PACKAGE_DIR, "bin", "aidlc-gate"),
      [...argv, "--json"],
      { cwd: this.root, env: this.env() },
    );
  }

  async must(...argv: string[]): Promise<Run> {
    const result = await this.gate(...argv);
    if (result.code !== 0) {
      throw new Error(
        `aidlc-gate ${argv.join(" ")} exited ${String(result.code)}: ${result.stderr}${result.stdout}`,
      );
    }
    return result;
  }

  /**
   * EN: Runs the command line that `.claude/settings.json` registers for the event, with the hook input on stdin and
   * EN: `CLAUDE_PROJECT_DIR` set, exactly as the host does. `cwd` of the process defaults to the fixture root.
   * RU: Запускает командную строку, зарегистрированную в `.claude/settings.json` для события, с входом хука на stdin
   * RU: и заданным `CLAUDE_PROJECT_DIR`, как это делает хост. `cwd` процесса по умолчанию - корень фикстуры.
   */
  hook(
    event: "PreToolUse" | "SubagentStop" | "Stop" | "SessionStart",
    entry: "pre-tool-use" | "subagent-stop" | "stop" | "session-start",
    input: Record<string, unknown>,
    options: { cwd?: string } = {},
  ): Promise<Run> {
    return runProcess("sh", ["-c", settingsCommand(event, entry)], {
      cwd: options.cwd ?? this.root,
      env: this.env(),
      input: JSON.stringify({ cwd: this.root, ...input }),
    });
  }

  /** EN: PreToolUse for a write tool. RU: PreToolUse для инструмента записи. */
  preWrite(
    path: string,
    extra: Record<string, unknown> = {},
    tool = "Edit",
  ): Promise<Run> {
    return this.hook("PreToolUse", "pre-tool-use", {
      hook_event_name: "PreToolUse",
      tool_name: tool,
      tool_input: { file_path: path },
      ...extra,
    });
  }

  /** EN: PreToolUse for a Bash command. RU: PreToolUse для команды Bash. */
  preBash(command: string, extra: Record<string, unknown> = {}): Promise<Run> {
    return this.hook("PreToolUse", "pre-tool-use", {
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_input: { command },
      ...extra,
    });
  }

  // -------------------------------------------------------------------------
  // EN: Steps of the loop. RU: Шаги цикла.
  // -------------------------------------------------------------------------

  /** EN: Plan checkpoint, tests, red gate, epoch 1 lock. RU: CP плана, тесты, красные ворота, блокировка эпохи 1. */
  async toLocked(): Promise<void> {
    await this.must("init", "--bolt", BOLT);
    await this.must(
      "checkpoint",
      "--bolt",
      BOLT,
      "--name",
      "plan",
      "--approved-by",
      "hana",
    );
    await this.must("phase", "--bolt", BOLT, "--set", "test-authoring");
    this.write({ [TEST_FILE]: TESTS_BASE });
    this.writePlan(PLAN_BASE);
    await this.must("red", "--bolt", BOLT);
    await this.must("lock", "--bolt", BOLT);
  }

  /** EN: Passes CP-B. RU: Проходит CP-B. */
  async toImplementing(): Promise<void> {
    await this.toLocked();
    await this.must(
      "checkpoint",
      "--bolt",
      BOLT,
      "--name",
      "tests",
      "--approved-by",
      "hana",
    );
  }

  /** EN: Implementation v1 and the green gate from phase `implementing`. RU: Реализация v1 и зеленые ворота из фазы `implementing`. */
  async toVerifyingFromImplementing(): Promise<void> {
    this.write({ [SRC_FILE]: IMPL_V1 });
    await this.must("green", "--bolt", BOLT);
  }

  /** EN: Implementation v1 and the green gate: phase `verifying`, round 1. RU: Реализация v1 и зеленые ворота: фаза `verifying`, раунд 1. */
  async toVerifying(): Promise<void> {
    await this.toImplementing();
    await this.toVerifyingFromImplementing();
  }

  writePlan(body: string): void {
    this.write({
      [`memory-bank/bolts/${BOLT}/vc-02-test-plan.md`]: `# Test plan\n\n\`\`\`yaml aidlc-traceability\nschema: aidlc-traceability/v1\n${body}\n\`\`\`\n`,
    });
  }

  /**
   * EN: Plan block with the base criteria and one extension per finding.
   * RU: Блок плана с базовыми критериями и одним расширением на замечание.
   */
  planWithExtensions(
    extensions: Record<string, { tests: string[]; epoch: number }>,
  ): void {
    const lines = Object.entries(extensions)
      .map(
        ([id, entry]) =>
          `  "${id}": { tests: ${JSON.stringify(entry.tests)}, epoch: ${String(entry.epoch)} }`,
      )
      .join("\n");
    this.writePlan(
      lines === "" ? PLAN_BASE : `${PLAN_BASE}\nextensions:\n${lines}`,
    );
  }

  /**
   * EN: One line of `src/chunk.ts` that contains `needle`, as the location of a scripted finding.
   * RU: Строка `src/chunk.ts`, содержащая `needle`, как расположение заданного замечания.
   */
  locate(needle: string): FindingBody["location"] {
    const lines = this.read(SRC_FILE).split("\n");
    const index = lines.findIndex((line) => line.includes(needle));
    if (index === -1) {
      throw new Error(`"${needle}" is not in ${SRC_FILE}`);
    }
    return {
      file: SRC_FILE,
      line_start: index + 1,
      line_end: index + 1,
      symbol: "split",
      snippet: (lines[index] ?? "").trim(),
    };
  }

  /**
   * EN: A functional finding that is load-bearing once confirmed (`ac-not-met`), located at the line with `needle`.
   * RU: Функциональное замечание, несущее после подтверждения (`ac-not-met`), в строке с `needle`.
   */
  acFinding(kind: "empty" | "hashtag" | "indent" = "empty"): FindingBody {
    const scripted = {
      empty: {
        needle: "const parts",
        title: "Empty text yields one empty part",
        claim: "split of an empty text returns [''] instead of no parts",
        trigger: 'split("")',
        sketch: 'expect(split("")).toEqual([])',
      },
      hashtag: {
        needle: "startsWith",
        title: "A hashtag line starts a part",
        claim:
          "a line that starts with # without a space is treated as a heading",
        trigger: 'split("a\\n#tag\\n")',
        sketch: 'expect(split("a\\n#tag\\n")).toEqual(["a\\n#tag\\n"])',
      },
      indent: {
        needle: "test(line)",
        title: "An indented heading is not recognised",
        claim: "a heading indented by up to three spaces does not start a part",
        trigger: 'split("a\\n  # h\\nx\\n")',
        sketch: 'expect(split("a\\n  # h\\nx\\n")).toHaveLength(2)',
      },
    }[kind];
    const body = makeFinding({
      category: "ac-not-met",
      rule: "chunking#AC-1",
      title: scripted.title,
      claim: scripted.claim,
      trigger: scripted.trigger,
      impact: "wrong parts are indexed",
      location: this.locate(scripted.needle),
      severity: "medium",
      confidence: 0.9,
      spec_ref: "chunking#AC-1",
      repro: { kind: "test", language: "ts", sketch: scripted.sketch },
    });
    delete body.attack;
    return body;
  }

  /**
   * EN: Writes the report of one role for the round; `reviewed_tree` and `base_commit` come from the state.
   * RU: Записывает отчет одной роли для раунда; `reviewed_tree` и `base_commit` берутся из состояния.
   */
  writeRoleReport(
    role: Role,
    round: number,
    findings: readonly FindingBody[] = [],
    overrides: Record<string, unknown> = {},
  ): string {
    const state = this.state();
    const report = {
      schema: "aidlc-findings/v1",
      bolt: BOLT,
      round,
      role,
      base_commit: state.base_commit,
      reviewed_tree: state.last_green?.reviewed_tree ?? "",
      coverage: [],
      ac_verdicts:
        role === "functional"
          ? ["chunking#AC-1", "chunking#AC-2", "chunking#EC-1"].map((ref) => ({
              ref,
              verdict: "compliant",
              evidence: [`${SRC_FILE}:1`],
            }))
          : [],
      previous: [],
      findings,
      unknowns: [],
      ...overrides,
    };
    const path = `${V}/round-${String(round)}/${role}.json`;
    this.write({ [path]: JSON.stringify(report, null, 2) });
    return path;
  }

  writeAllRoles(
    round: number,
    findings: Partial<Record<Role, readonly FindingBody[]>> = {},
  ): void {
    for (const role of ["security", "functional", "edge-case"] as const) {
      this.writeRoleReport(role, round, findings[role] ?? []);
    }
  }

  writeVerdict(
    round: number,
    finding: string,
    verdict: "confirm" | "refute" | "unverified" = "confirm",
  ): void {
    this.write({
      [`${V}/round-${String(round)}/triage/${finding}.independent.json`]:
        JSON.stringify({
          schema: "aidlc-verdict/v1",
          bolt: BOLT,
          round,
          finding,
          lens: "independent",
          verdict,
          grounds: "other",
          evidence: [{ ref: `${SRC_FILE}:1`, note: "traced" }],
          severity_adjustment: "none",
          rationale: "The cited code behaves as the finding claims.",
        }),
    });
  }

  /** EN: ingest, verdicts for the triage plan, tally. RU: ingest, вердикты по плану триажа, tally. */
  async triage(round: number, verdict: "confirm" | "refute" = "confirm") {
    await this.must("ingest", "--bolt", BOLT, "--round", String(round));
    const plan = await this.must("triage-plan", "--bolt", BOLT);
    const ids = (plan.json["plan"] as { finding: string }[]).map(
      (item) => item.finding,
    );
    for (const id of ids) {
      this.writeVerdict(round, id, verdict);
    }
    await this.must("tally", "--bolt", BOLT, "--round", String(round));
    return ids;
  }

  /**
   * EN: One fix cycle after decision `fix`: repro tests of the test author (red --findings, lock), the implementer's
   * EN: change and the green gate. `tests` is the whole test file: a later lock may only add tests.
   * RU: Один цикл исправления после решения `fix`: repro-тесты автора тестов (red --findings, lock), правка
   * RU: исполнителя и зеленые ворота. `tests` - весь файл тестов: следующая блокировка может только добавлять тесты.
   */
  async fixCycle(options: {
    tests: string;
    extensions: Record<string, { tests: string[]; epoch: number }>;
    production: string;
  }): Promise<void> {
    this.write({ [TEST_FILE]: options.tests });
    this.planWithExtensions(options.extensions);
    await this.must("red", "--bolt", BOLT, "--findings");
    await this.must("lock", "--bolt", BOLT);
    this.write({ [SRC_FILE]: options.production });
    await this.must("green", "--bolt", BOLT);
  }

  async approveReport(): Promise<void> {
    await this.must(
      "checkpoint",
      "--bolt",
      BOLT,
      "--name",
      "report",
      "--approved-by",
      "hana",
    );
  }
}

export interface LedgerEntry {
  id: string;
  status: string;
  fix_attempts: number;
  regression_of: string | null;
  load_bearing: boolean;
  verification: { status: string };
  resolution: { kind: string; by: string } | null;
  report: { title: string; location: { symbol: string } };
}
