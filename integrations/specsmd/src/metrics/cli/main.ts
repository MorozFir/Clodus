// EN: Command line `aidlc-metrics`: commands `intent`, `range`, `report` and the in-process runner.
// RU: Командная строка `aidlc-metrics`: команды `intent`, `range`, `report` и запуск внутри процесса.
import { mkdir, readFile, realpath } from "node:fs/promises";
import {
  basename,
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from "node:path";
import {
  runCli,
  type CliIo,
  type CliSpec,
  type CommandContext,
  type CommandSpec,
} from "../../shared/cli.js";
import { UsageError } from "../../shared/errors.js";
import { writeAtomic } from "../../shared/fs-atomic.js";
import { workTreeRoot } from "../git-history.js";
import {
  assertIntentExists,
  buildIntentMetrics,
  buildRangeMetrics,
} from "../intent-metrics.js";
import {
  buildBaselineReport,
  renderBaselineJson,
  renderBaselineMarkdown,
} from "../report/baseline.js";
import {
  buildComparisonReport,
  loadBaseline,
  loadTargets,
  renderComparisonJson,
  renderComparisonMarkdown,
} from "../report/comparison.js";
import type { MetricSet, TargetSpec } from "../types.js";
import { renderSet } from "./render.js";

// EN: Dependencies of a run; `now` is the clock of `generated_at`.
// RU: Зависимости запуска; `now` - часы для `generated_at`.
export interface MetricsCliOptions {
  readonly now?: () => Date;
}

interface Settings {
  readonly json: boolean;
  readonly now: () => Date;
}

const REF_OPTION = {
  type: "string",
  description: "Revision whose history is measured (default HEAD)",
  valueName: "revision",
} as const;

function setText(set: MetricSet, json: boolean): string {
  return json ? JSON.stringify(set) : renderSet(set);
}

function intentCommand(settings: Settings): CommandSpec {
  return {
    name: "intent",
    summary: "Process metrics of one intent",
    positionals: [{ name: "intent", description: "Intent id", required: true }],
    options: { ref: REF_OPTION },
    run: async (context) => {
      const id = context.positionals[0] ?? "";
      const root = await workTreeRoot(context.cwd);
      const ref = context.getString("ref");
      const set = await buildIntentMetrics(id, {
        root,
        ...(ref === undefined ? {} : { ref }),
        now: settings.now,
      });
      return { text: setText(set, settings.json) };
    },
  };
}

function rangeCommand(settings: Settings): CommandSpec {
  return {
    name: "range",
    summary: "Merge and record commit metrics of a range of history",
    positionals: [
      { name: "range", description: "<from>..<to>", required: true },
    ],
    run: async (context) => {
      const root = await workTreeRoot(context.cwd);
      const set = await buildRangeMetrics(context.positionals[0] ?? "", {
        root,
        now: settings.now,
      });
      return { text: setText(set, settings.json) };
    },
  };
}

// EN: Absolute path of `out` with symbolic links of its existing part resolved; it must lie below the work tree root.
// RU: Абсолютный путь `out` с разрешенными символическими ссылками существующей части; он должен лежать внутри корня дерева.
async function resolveOutPath(
  root: string,
  cwd: string,
  out: string,
): Promise<string> {
  const absolute = resolve(cwd, out);
  const rest: string[] = [];
  let existing = absolute;
  let real: string | null = null;
  while (real === null) {
    try {
      real = await realpath(existing);
    } catch {
      rest.unshift(basename(existing));
      const parent = dirname(existing);
      if (parent === existing) {
        throw new UsageError(`--out path ${out} cannot be resolved`);
      }
      existing = parent;
    }
  }
  const target = join(real, ...rest);
  const inside = relative(await realpath(root), target);
  if (
    inside === "" ||
    inside === ".." ||
    inside.startsWith(`..${sep}`) ||
    isAbsolute(inside)
  ) {
    throw new UsageError(
      `--out path ${out} is outside the repository work tree`,
    );
  }
  return target;
}

function duplicate(items: readonly string[]): string | undefined {
  return items.find((item, index) => items.indexOf(item) !== index);
}

// EN: Lines of the notes file, one note per non-empty line; a leading bullet mark is dropped.
// RU: Строки файла заметок, одна заметка на непустую строку; ведущий маркер списка отбрасывается.
async function readNotes(path: string): Promise<string[]> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch {
    throw new UsageError(`notes file ${path} cannot be read`);
  }
  return text
    .split("\n")
    .map((line) => line.replace(/^\s*-\s+/, "").trim())
    .filter((line) => line !== "");
}

async function runReport(
  context: CommandContext,
  settings: Settings,
): Promise<{ text: string }> {
  const intents = context.getStrings("intent");
  const out = context.requireString("out");
  const ref = context.getString("ref");
  const baselinePath = context.getString("baseline");
  const targetsPath = context.getString("targets");
  const notesPath = context.getString("notes");
  const repeated = duplicate(intents);
  if (repeated !== undefined) {
    throw new UsageError(`intent ${repeated} is given more than once`);
  }
  if (!out.endsWith(".md") || out.endsWith("/.md")) {
    throw new UsageError(`--out path ${out} must end with .md`);
  }
  const comparing = baselinePath !== undefined;
  if (!comparing && (targetsPath !== undefined || notesPath !== undefined)) {
    throw new UsageError("--targets and --notes require --baseline");
  }
  if (comparing && intents.length !== 1) {
    throw new UsageError("--baseline compares exactly one --intent");
  }
  const root = await workTreeRoot(context.cwd);
  const markdownPath = await resolveOutPath(root, context.cwd, out);
  // EN: Inputs are read and checked before any intent is measured, so a refusal writes no file.
  // RU: Входные файлы читаются и проверяются до измерения интентов, поэтому отказ не записывает файлов.
  const aggregate =
    baselinePath === undefined
      ? null
      : await loadBaseline(resolve(context.cwd, baselinePath));
  const targets: ReadonlyMap<string, TargetSpec> =
    targetsPath === undefined
      ? new Map()
      : await loadTargets(resolve(context.cwd, targetsPath));
  const notes =
    notesPath === undefined
      ? []
      : await readNotes(resolve(context.cwd, notesPath));
  for (const id of intents) {
    await assertIntentExists(root, id);
  }
  const generated = settings.now();
  const sets: MetricSet[] = [];
  for (const id of intents) {
    sets.push(
      await buildIntentMetrics(id, {
        root,
        ...(ref === undefined ? {} : { ref }),
        now: () => generated,
      }),
    );
  }
  const command = [
    "aidlc-metrics report",
    ...intents.map((id) => `--intent ${id}`),
    ...(ref === undefined ? [] : [`--ref ${ref}`]),
    ...(baselinePath === undefined ? [] : [`--baseline ${baselinePath}`]),
    ...(targetsPath === undefined ? [] : [`--targets ${targetsPath}`]),
    ...(notesPath === undefined ? [] : [`--notes ${notesPath}`]),
    `--out ${out}`,
  ].join(" ");
  const options = { generatedAt: generated.toISOString(), command, notes };
  const [markdown, json] =
    aggregate === null
      ? (() => {
          const report = buildBaselineReport(sets, options);
          return [renderBaselineMarkdown(report), renderBaselineJson(report)];
        })()
      : (() => {
          const report = buildComparisonReport(
            sets[0] as MetricSet,
            aggregate,
            targets,
            options,
          );
          return [
            renderComparisonMarkdown(report),
            renderComparisonJson(report),
          ];
        })();
  const jsonPath = `${markdownPath.slice(0, -".md".length)}.json`;
  await mkdir(dirname(markdownPath), { recursive: true });
  await writeAtomic(markdownPath, markdown);
  await writeAtomic(jsonPath, json);
  return {
    text: settings.json
      ? JSON.stringify({ markdown: markdownPath, json: jsonPath })
      : `wrote ${markdownPath}\nwrote ${jsonPath}`,
  };
}

function reportCommand(settings: Settings): CommandSpec {
  return {
    name: "report",
    summary:
      "Baseline report of several intents, or with --baseline the comparison of one intent (.md and .json)",
    options: {
      intent: {
        type: "string",
        description: "Intent id, in report order",
        valueName: "intent",
        multiple: true,
        required: true,
      },
      out: {
        type: "string",
        description:
          "Path of the report .md inside the work tree; the .json is written next to it",
        valueName: "path",
        required: true,
      },
      baseline: {
        type: "string",
        description:
          "baseline.json to compare the single --intent with (comparison report)",
        valueName: "path",
      },
      targets: {
        type: "string",
        description:
          "targets.yaml with the target of each metric (needs --baseline)",
        valueName: "path",
      },
      notes: {
        type: "string",
        description:
          "Text file, one note per line, written to the Notes section (needs --baseline)",
        valueName: "path",
      },
      ref: REF_OPTION,
    },
    run: (context) => runReport(context, settings),
  };
}

function buildSpec(settings: Settings): CliSpec {
  return {
    name: "aidlc-metrics",
    summary: "Process metrics of intents and ranges of history",
    commands: [
      intentCommand(settings),
      rangeCommand(settings),
      reportCommand(settings),
    ],
  };
}

/**
 * EN: Runs one command line with the given streams, environment and working directory; returns the exit code.
 * EN: `--json` prints the bare result object (no envelope) and nothing on stdout when the run fails.
 * RU: Выполняет одну командную строку с заданными потоками, окружением и рабочим каталогом; возвращает код завершения.
 * RU: `--json` печатает сам объект результата (без оболочки) и ничего в stdout при ошибке запуска.
 */
export function runMetricsCli(
  argv: readonly string[],
  io?: CliIo,
  options: MetricsCliOptions = {},
): Promise<number> {
  const settings: Settings = {
    json: argv.includes("--json"),
    now: options.now ?? (() => new Date()),
  };
  return runCli(
    buildSpec(settings),
    argv.filter((token) => token !== "--json"),
    io,
  );
}
