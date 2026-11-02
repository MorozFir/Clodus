// EN: Decision kind of a command line (decision-kind-rules AC-3, EC-1, EC-2; runner-plan PC-6). The `aidlc-gate`
// EN: invocations are found with the invocation finder of the hook's worker guard (`findGateInvocations`: launchers,
// EN: shell strings, path and `node` forms) and named with `humanOnlyCommand`, so the hook and the rules classify the
// EN: same line the same way; a line the guard can only fail closed on is `unreadable`, never `none`.
// RU: Вид решения командной строки (decision-kind-rules AC-3, EC-1, EC-2; runner-plan PC-6). Вызовы `aidlc-gate`
// RU: находятся функцией поиска вызовов защиты рабочих хука (`findGateInvocations`: запускающие программы, строки
// RU: оболочек, формы с путем и через `node`) и называются функцией `humanOnlyCommand`, поэтому хук и правила одинаково
// RU: классифицируют одну и ту же строку; строка, по которой защита может только запретить, - `unreadable`, а не `none`.
import {
  findGateInvocations,
  hasGluedGroup,
  humanOnlyCommand,
} from "../hook/bash-rules.js";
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
  | { readonly status: "invalid"; readonly reason: string }
  | { readonly status: "unreadable"; readonly reason: string };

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
 * EN: `gh pr create`) gives `decision`; none gives `none`; more than one gives `multiple` (one decision per call); a
 * EN: `conflict resolve` without a static resolution gives `invalid`; a line whose gate command cannot be read (see
 * EN: `findGateInvocations`, plus arguments supplied or expanded at run time without a literal decision command) gives
 * EN: `unreadable`.
 * RU: Классифицирует командную строку: ровно одна команда решения человека (`aidlc-gate` в любой форме запуска,
 * RU: `git push`, `gh pr create`) дает `decision`; ни одной - `none`; больше одной - `multiple` (одно решение на вызов);
 * RU: `conflict resolve` без статической резолюции дает `invalid`; строка, команду ворот которой нельзя прочитать (см.
 * RU: `findGateInvocations`, а также аргументы, добавляемые или раскрываемые при запуске без литеральной команды
 * RU: решения), дает `unreadable`.
 */
export function classifyCommandLine(text: string): CommandLineClass {
  const parsed = parseCommandLine(text);
  if (parsed.unparsable) {
    return { status: "invalid", reason: "the command cannot be parsed" };
  }
  // EN: The Bash tool runs zsh, where a parenthesized group glued to a word is a glob (`aidlc-g(a)te`): the line cannot
  // EN: be read as a command line.
  // RU: Инструмент Bash запускает zsh, где группа в скобках, приклеенная к слову, - шаблон glob (`aidlc-g(a)te`): строку
  // RU: нельзя прочитать как командную строку.
  if (hasGluedGroup(text)) {
    return {
      status: "unreadable",
      reason:
        "the decision of the command cannot be determined: a parenthesized group glued to a word is a glob in zsh",
    };
  }
  const scan = findGateInvocations(text);
  if (scan.status === "unreadable") {
    return {
      status: "unreadable",
      reason: `the decision of the command cannot be determined: ${scan.reason}`,
    };
  }
  const found: DecisionCommand[] = [];
  for (const invocation of scan.invocations) {
    const name = humanOnlyCommand(invocation.args);
    if (name === null) {
      if (invocation.filled) {
        return {
          status: "unreadable",
          reason: `the decision of the command cannot be determined: ${invocation.program} gets arguments supplied at run time (xargs, find -exec)`,
        };
      }
      if (invocation.expanded !== null) {
        return {
          status: "unreadable",
          reason: `the decision of the command cannot be determined: the word ${invocation.expanded} of ${invocation.program} is known only at run time`,
        };
      }
      continue;
    }
    if (!isGateDecisionCommand(name)) {
      return {
        status: "invalid",
        reason: `aidlc-gate ${name} has no decision kind`,
      };
    }
    const result = classifyGateCommand(name, invocation.args);
    if (!result.ok) {
      return { status: "invalid", reason: result.reason };
    }
    found.push(result.value);
  }
  for (const simple of parsed.commands) {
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
