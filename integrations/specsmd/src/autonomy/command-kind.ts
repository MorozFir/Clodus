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
  classifyPublishInvocation,
  invocationOfWords,
  type PublishInvocation,
} from "./publish-policy.js";
import {
  classifyGateCommand,
  GATE_DECISION_COMMANDS,
  type DecisionCommand,
  type DecisionKind,
  type GateDecisionCommand,
} from "./rules.js";

// EN: Result of classifying a command line; a push-mr decision also carries the invocation it was read from.
// RU: Результат классификации командной строки; решение push-mr несет также вызов, из которого оно прочитано.
export type CommandLineClass =
  | {
      readonly status: "decision";
      readonly value: DecisionCommand;
      readonly invocation?: PublishInvocation;
    }
  | { readonly status: "none" }
  | { readonly status: "multiple"; readonly commands: readonly string[] }
  | { readonly status: "invalid"; readonly reason: string }
  | { readonly status: "unreadable"; readonly reason: string };

const isGateDecisionCommand = (name: string): name is GateDecisionCommand =>
  (GATE_DECISION_COMMANDS as readonly string[]).includes(name);

// EN: A decision found in the line; a push-mr decision carries its invocation.
// RU: Решение, найденное в строке; решение push-mr несет свой вызов.
interface FoundDecision {
  readonly value: DecisionCommand;
  readonly invocation?: PublishInvocation;
}

// EN: A push-mr decision found in a simple command, with its invocation.
// RU: Решение push-mr, найденное в простой команде, вместе с его вызовом.
interface PushFound extends FoundDecision {
  readonly invocation: PublishInvocation;
}

// EN: The seven push-mr commands (`classifyPublishInvocation`) in the launcher forms of `invocationOfWords`.
// RU: Семь команд push-mr (`classifyPublishInvocation`) в формах запуска `invocationOfWords`.
function pushCommand(words: readonly string[]): PushFound | null {
  const invocation = invocationOfWords(words);
  if (invocation === null) {
    return null;
  }
  const name = classifyPublishInvocation(invocation);
  if (name === null) {
    return null;
  }
  return {
    value: {
      command: name,
      kind: "push-mr",
      isProceduralAllowed: false,
      isBudgetRaise: false,
      bolt: null,
    },
    invocation,
  };
}

/**
 * EN: Classifies a command line: exactly one human-decision command (`aidlc-gate` in any launcher form or one of the
 * EN: seven push-mr commands) gives `decision`; none gives `none`; more than one gives `multiple` (one decision per
 * EN: call); a `conflict resolve` without a static resolution gives `invalid`; a line whose gate command cannot be read
 * EN: (see `findGateInvocations`, plus arguments supplied or expanded at run time without a literal decision command)
 * EN: gives `unreadable`.
 * RU: Классифицирует командную строку: ровно одна команда решения человека (`aidlc-gate` в любой форме запуска или одна
 * RU: из семи команд push-mr) дает `decision`; ни одной - `none`; больше одной - `multiple` (одно решение на вызов);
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
  const found: FoundDecision[] = [];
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
    found.push({ value: result.value });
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
      commands: found.map((item) => item.value.command),
    };
  }
  return first.invocation === undefined
    ? { status: "decision", value: first.value }
    : { status: "decision", value: first.value, invocation: first.invocation };
}

/**
 * EN: Decision kind of a command line holding exactly one human-decision command, else `null`.
 * RU: Вид решения командной строки с ровно одной командой решения человека, иначе `null`.
 */
export function kindOfCommand(text: string): DecisionKind | null {
  const result = classifyCommandLine(text);
  return result.status === "decision" ? result.value.kind : null;
}
