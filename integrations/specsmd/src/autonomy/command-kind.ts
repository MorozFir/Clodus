// EN: Decision kind of a command line (decision-kind-rules AC-3, EC-1, EC-2). The line is split with the parser of the
// EN: hook and `aidlc-gate` arguments are extracted with `gateArguments` / `humanOnlyCommand` of the hook, so the hook and
// EN: the rules classify the same argv the same way.
// RU: Вид решения командной строки (decision-kind-rules AC-3, EC-1, EC-2). Строка разбирается разборщиком хука, аргументы
// RU: `aidlc-gate` извлекаются функциями `gateArguments` / `humanOnlyCommand` хука, поэтому хук и правила одинаково
// RU: классифицируют одни и те же аргументы.
import { gateArguments, humanOnlyCommand } from "../hook/bash-rules.js";
import { parseCommandLine } from "../hook/shell.js";
import {
  classifyGateCommand,
  GATE_DECISION_COMMANDS,
  type DecisionCommand,
  type DecisionKind,
  type GateDecisionCommand,
} from "./rules.js";

// EN: Result of classifying a command line.
// RU: Результат классификации командной строки.
export type CommandLineClass =
  | { readonly status: "decision"; readonly value: DecisionCommand }
  | { readonly status: "none" }
  | { readonly status: "multiple"; readonly commands: readonly string[] }
  | { readonly status: "invalid"; readonly reason: string };

const baseName = (word: string): string =>
  word.slice(word.lastIndexOf("/") + 1);

// EN: Global options of git that take a separate value.
// RU: Глобальные опции git, принимающие отдельное значение.
const GIT_VALUE_OPTIONS = new Set([
  "-C",
  "-c",
  "--git-dir",
  "--work-tree",
  "--namespace",
  "--super-prefix",
  "--config-env",
]);

// EN: Subcommand of a git invocation after its global options.
// RU: Подкоманда вызова git после его глобальных опций.
function gitSubcommand(args: readonly string[]): string {
  let position = 0;
  while (position < args.length) {
    const arg = args[position] ?? "";
    if (GIT_VALUE_OPTIONS.has(arg)) {
      position += 2;
    } else if (arg.startsWith("-")) {
      position += 1;
    } else {
      return arg;
    }
  }
  return "";
}

const isGateDecisionCommand = (name: string): name is GateDecisionCommand =>
  (GATE_DECISION_COMMANDS as readonly string[]).includes(name);

// EN: `git push` and `gh pr create` are push-mr decisions.
// RU: `git push` и `gh pr create` - решения push-mr.
function pushCommand(words: readonly string[]): DecisionCommand | null {
  const name = baseName(words[0] ?? "");
  const args = words.slice(1);
  if (name === "git" && gitSubcommand(args) === "push") {
    return pushDecision("git push");
  }
  if (name === "gh") {
    const [group, action] = args.filter((arg) => !arg.startsWith("-"));
    if (group === "pr" && action === "create") {
      return pushDecision("gh pr create");
    }
  }
  return null;
}

const pushDecision = (command: string): DecisionCommand => ({
  command,
  kind: "push-mr",
  isProceduralAllowed: false,
  isBudgetRaise: false,
  bolt: null,
});

/**
 * EN: Classifies a command line: exactly one human-decision command (`aidlc-gate` in any launcher form, `git push`,
 * EN: `gh pr create`) gives `decision`; none gives `none`; more than one gives `multiple` (one decision per call); an
 * EN: unparsable line or a `conflict resolve` without a static resolution gives `invalid`.
 * RU: Классифицирует командную строку: ровно одна команда решения человека (`aidlc-gate` в любой форме запуска,
 * RU: `git push`, `gh pr create`) дает `decision`; ни одной - `none`; больше одной - `multiple` (одно решение на вызов);
 * RU: неразбираемая строка или `conflict resolve` без статической резолюции дают `invalid`.
 */
export function classifyCommandLine(text: string): CommandLineClass {
  const parsed = parseCommandLine(text);
  if (parsed.unparsable) {
    return { status: "invalid", reason: "the command cannot be parsed" };
  }
  const found: DecisionCommand[] = [];
  for (const simple of parsed.commands) {
    const gateArgs = gateArguments(simple.words);
    if (gateArgs !== null) {
      const name = humanOnlyCommand(gateArgs);
      if (name === null) {
        continue;
      }
      if (!isGateDecisionCommand(name)) {
        return {
          status: "invalid",
          reason: `aidlc-gate ${name} has no decision kind`,
        };
      }
      const result = classifyGateCommand(name, gateArgs);
      if (!result.ok) {
        return { status: "invalid", reason: result.reason };
      }
      found.push(result.value);
      continue;
    }
    const push = pushCommand(simple.words);
    if (push !== null) {
      found.push(push);
    }
  }
  const [first] = found;
  if (first === undefined) {
    return { status: "none" };
  }
  if (found.length > 1) {
    return {
      status: "multiple",
      commands: found.map((item) => item.command),
    };
  }
  return { status: "decision", value: first };
}

/**
 * EN: Decision kind of a command line holding exactly one human-decision command, else `null`.
 * RU: Вид решения командной строки с ровно одной командой решения человека, иначе `null`.
 */
export function kindOfCommand(text: string): DecisionKind | null {
  const result = classifyCommandLine(text);
  return result.status === "decision" ? result.value.kind : null;
}
