// EN: Rule table of the autonomy policy: decision kind and effective level -> coordinator or human. The module is pure
// EN: (no file system, no imports of the hook) so the gate, the hook and the `aidlc-run` handlers can all load it.
// RU: Таблица правил политики автономности: вид решения и действующий уровень -> координатор или человек. Модуль чистый
// RU: (без файловой системы и без импорта хука), поэтому его загружают ворота, хук и обработчики `aidlc-run`.

// EN: Autonomy levels, from the least to the most delegated.
// RU: Уровни автономности, от наименее к наиболее делегированному.
export const AUTONOMY_LEVELS = [
  "supervised",
  "assisted",
  "autonomous",
] as const;
export type AutonomyLevel = (typeof AUTONOMY_LEVELS)[number];

// EN: Level in effect when neither the intent nor the project sets one.
// RU: Уровень, действующий, когда его не задают ни намерение, ни проект.
export const DEFAULT_LEVEL: AutonomyLevel = "supervised";

// EN: Kinds of decisions the coordinator session may be asked to take.
// RU: Виды решений, которые может потребоваться принять сессии координатора.
export const DECISION_KINDS = [
  "checkpoint",
  "disposition",
  "procedural",
  "push-mr",
  "spec-wrong",
  "abort",
  "scope",
] as const;
export type DecisionKind = (typeof DECISION_KINDS)[number];

// EN: Who takes a decision.
// RU: Кто принимает решение.
export const DECIDERS = ["coordinator", "human"] as const;
export type Decider = (typeof DECIDERS)[number];

// EN: Kinds that belong to the human at every level; their rule is `always-human.<kind>`.
// RU: Виды, принадлежащие человеку на любом уровне; их правило - `always-human.<kind>`.
export const ALWAYS_HUMAN_KINDS: readonly DecisionKind[] = [
  "push-mr",
  "spec-wrong",
  "abort",
  "scope",
];

// EN: Kinds each level delegates to the coordinator; every other pair belongs to the human.
// RU: Виды, которые каждый уровень делегирует координатору; все остальные пары принадлежат человеку.
const DELEGATED: Readonly<Record<AutonomyLevel, readonly DecisionKind[]>> = {
  supervised: [],
  assisted: ["procedural"],
  autonomous: ["checkpoint", "disposition", "procedural"],
};

// EN: Rule recorded for a decision taken by the human.
// RU: Правило, записываемое для решения, принятого человеком.
export const HUMAN_RULE = "human";

// EN: Rule of the budget exception: no round left and a load-bearing finding open (CP3 decision 3).
// RU: Правило исключения бюджета: раундов не осталось и открыто несущее замечание (решение CP3 3).
export const BUDGET_EXHAUSTED_RULE =
  "always-human.budget-exhausted-load-bearing";

// EN: Outcome of the rule table for one kind at one level.
// RU: Результат таблицы правил для одного вида на одном уровне.
export interface RuleDecision {
  readonly kind: DecisionKind;
  readonly level: AutonomyLevel;
  readonly decision: Decider;
  readonly rule: string;
}

/**
 * EN: True for one of the three level literals (lowercase only).
 * RU: True для одного из трех литералов уровня (только нижний регистр).
 */
export function isAutonomyLevel(value: unknown): value is AutonomyLevel {
  return (
    typeof value === "string" &&
    (AUTONOMY_LEVELS as readonly string[]).includes(value)
  );
}

/**
 * EN: True for one of the seven kind literals (lowercase only).
 * RU: True для одного из семи литералов вида (только нижний регистр).
 */
export function isDecisionKind(value: unknown): value is DecisionKind {
  return (
    typeof value === "string" &&
    (DECISION_KINDS as readonly string[]).includes(value)
  );
}

/**
 * EN: Position of the level in `supervised` < `assisted` < `autonomous` (0, 1, 2); a raise has a higher rank.
 * RU: Позиция уровня в порядке `supervised` < `assisted` < `autonomous` (0, 1, 2); повышение имеет больший ранг.
 */
export function levelRank(level: AutonomyLevel): number {
  return AUTONOMY_LEVELS.indexOf(level);
}

/**
 * EN: Looks up who takes a decision of `kind` at `level` and the name of the rule.
 * RU: Определяет, кто принимает решение вида `kind` на уровне `level`, и имя правила.
 */
export function decide(level: AutonomyLevel, kind: DecisionKind): RuleDecision {
  if (ALWAYS_HUMAN_KINDS.includes(kind)) {
    return { kind, level, decision: "human", rule: `always-human.${kind}` };
  }
  return {
    kind,
    level,
    decision: DELEGATED[level].includes(kind) ? "coordinator" : "human",
    rule: `${level}.${kind}`,
  };
}

/**
 * EN: Map of every decision kind to its decider at `level`, in the order of `DECISION_KINDS`.
 * RU: Отображение каждого вида решения на принимающего его на уровне `level`, в порядке `DECISION_KINDS`.
 */
export function rulesFor(level: AutonomyLevel): Record<DecisionKind, Decider> {
  const rules = {} as Record<DecisionKind, Decider>;
  for (const kind of DECISION_KINDS) {
    rules[kind] = decide(level, kind).decision;
  }
  return rules;
}

// ---------------------------------------------------------------------------
// EN: Budget exception.  RU: Исключение бюджета.
// ---------------------------------------------------------------------------

// EN: Round counters of a bolt (`verification/state.json`) and the number of open load-bearing findings.
// RU: Счетчики раундов болта (`verification/state.json`) и число открытых несущих замечаний.
export interface BudgetSnapshot {
  readonly round: number;
  readonly maxRounds: number;
  readonly extraRoundsUsed: number;
  readonly maxExtraRounds: number;
  readonly openLoadBearing: number;
}

/**
 * EN: No round of the budget is left: the last round is reached and every extra round is used.
 * RU: Раундов бюджета не осталось: достигнут последний раунд и использованы все дополнительные раунды.
 */
export function isBudgetExhausted(budget: BudgetSnapshot): boolean {
  return (
    budget.round >= budget.maxRounds &&
    budget.extraRoundsUsed >= budget.maxExtraRounds
  );
}

/**
 * EN: Applies the budget exception to the decision on a budget raise (`aidlc-gate budget`, `resume --extra-round`):
 * EN: a coordinator decision becomes a human one with `BUDGET_EXHAUSTED_RULE` when no round is left and a
 * EN: load-bearing finding is open; any other decision is returned unchanged.
 * RU: Применяет исключение бюджета к решению об увеличении бюджета (`aidlc-gate budget`, `resume --extra-round`):
 * RU: решение координатора становится решением человека с `BUDGET_EXHAUSTED_RULE`, если раундов не осталось и
 * RU: открыто несущее замечание; любое другое решение возвращается без изменений.
 */
export function applyBudgetException(
  decision: RuleDecision,
  budget: BudgetSnapshot,
): RuleDecision {
  if (
    decision.decision === "coordinator" &&
    budget.openLoadBearing > 0 &&
    isBudgetExhausted(budget)
  ) {
    return { ...decision, decision: "human", rule: BUDGET_EXHAUSTED_RULE };
  }
  return decision;
}

/**
 * EN: Decision on a budget raise of `kind` (default `disposition`) at `level` with the budget exception applied.
 * RU: Решение об увеличении бюджета вида `kind` (по умолчанию `disposition`) на уровне `level` с исключением бюджета.
 */
export function decideBudgetRaise(
  level: AutonomyLevel,
  budget: BudgetSnapshot,
  kind: DecisionKind = "disposition",
): RuleDecision {
  return applyBudgetException(decide(level, kind), budget);
}

/**
 * EN: True when the coordinator may declare a decision on `command` procedural at `level`: the command allows the
 * EN: declaration and, for a budget raise (`budget`, `resume --extra-round`), the level is `autonomous`; below it a
 * EN: budget raise stays a human decision (runner-plan PC-7, CP3 decision 3).
 * RU: True, если координатор может объявить решение по `command` процедурным на уровне `level`: команда допускает
 * RU: объявление и, для увеличения бюджета (`budget`, `resume --extra-round`), уровень равен `autonomous`; ниже него
 * RU: увеличение бюджета остается решением человека (runner-plan PC-7, решение CP3 3).
 */
export function mayDeclareProcedural(
  command: {
    readonly isProceduralAllowed: boolean;
    readonly isBudgetRaise: boolean;
  },
  level: AutonomyLevel | null,
): boolean {
  return (
    command.isProceduralAllowed &&
    (!command.isBudgetRaise || level === "autonomous")
  );
}

// ---------------------------------------------------------------------------
// EN: Human-decision commands of the gate.  RU: Команды ворот, требующие решения человека.
// ---------------------------------------------------------------------------

// EN: Names of the human-decision commands of `aidlc-gate`, as `humanOnlyCommand` of the hook returns them.
// RU: Имена команд `aidlc-gate`, требующих решения человека, в том виде, в каком их возвращает `humanOnlyCommand` хука.
export const GATE_DECISION_COMMANDS = [
  "checkpoint",
  "resume",
  "abort",
  "budget",
  "finding accept",
  "conflict resolve",
  "lock --upstream",
] as const;
export type GateDecisionCommand = (typeof GATE_DECISION_COMMANDS)[number];

// EN: Classification of one human-decision command: its kind and the facts the rules need.
// RU: Классификация одной команды решения человека: ее вид и факты, нужные правилам.
export interface DecisionCommand {
  // EN: Command as recorded in the decision line: `checkpoint plan`, `resume --extra-round`, `conflict resolve spec-wrong`.
  // RU: Команда в записи строки решения: `checkpoint plan`, `resume --extra-round`, `conflict resolve spec-wrong`.
  readonly command: string;
  readonly kind: DecisionKind;
  // EN: The coordinator may declare the decision `procedural` (resume, conflict resolve test-wrong|implementation-wrong).
  // RU: Координатор может объявить решение процедурным (resume, conflict resolve test-wrong|implementation-wrong).
  readonly isProceduralAllowed: boolean;
  // EN: The command raises the budget (`budget`, `resume --extra-round`): the budget exception applies.
  // RU: Команда увеличивает бюджет (`budget`, `resume --extra-round`): применяется исключение бюджета.
  readonly isBudgetRaise: boolean;
  // EN: Static value of `--bolt`, or `null`.
  // RU: Статическое значение `--bolt` либо `null`.
  readonly bolt: string | null;
}

export type DecisionCommandResult =
  | { readonly ok: true; readonly value: DecisionCommand }
  | { readonly ok: false; readonly reason: string };

// EN: A word whose value is known only when the shell runs it.
// RU: Слово, значение которого известно только при выполнении оболочкой.
const isDynamic = (word: string): boolean => /[$`]/.test(word);

/**
 * EN: Value of the option `--<name>` (`--name value` or `--name=value`, the last one wins), or `undefined`.
 * RU: Значение опции `--<name>` (`--name value` или `--name=value`, побеждает последнее) либо `undefined`.
 */
export function optionValue(
  args: readonly string[],
  name: string,
): string | undefined {
  let value: string | undefined;
  args.forEach((arg, position) => {
    if (arg === `--${name}`) {
      value = args[position + 1];
    } else if (arg.startsWith(`--${name}=`)) {
      value = arg.slice(name.length + 3);
    }
  });
  return value;
}

/**
 * EN: True when the option `--<name>` is present, with or without an attached value.
 * RU: True, если опция `--<name>` присутствует, с присоединенным значением или без него.
 */
export function hasOption(args: readonly string[], name: string): boolean {
  return args.some(
    (arg) => arg === `--${name}` || arg.startsWith(`--${name}=`),
  );
}

function staticValue(args: readonly string[], name: string): string | null {
  const value = optionValue(args, name);
  return value === undefined || value === "" || isDynamic(value) ? null : value;
}

/**
 * EN: Kind and facts of a human-decision command of `aidlc-gate`; `name` is the command name (`GATE_DECISION_COMMANDS`)
 * EN: and `args` the arguments after `aidlc-gate`. `conflict resolve` needs a static `--as` of the three resolutions.
 * RU: Вид и факты команды `aidlc-gate`, требующей решения человека; `name` - имя команды (`GATE_DECISION_COMMANDS`),
 * RU: `args` - аргументы после `aidlc-gate`. `conflict resolve` требует статического `--as` одной из трех резолюций.
 */
export function classifyGateCommand(
  name: GateDecisionCommand,
  args: readonly string[],
): DecisionCommandResult {
  const bolt = staticValue(args, "bolt");
  const make = (
    command: string,
    kind: DecisionKind,
    flags: { procedural?: boolean; budget?: boolean } = {},
  ): DecisionCommandResult => ({
    ok: true,
    value: {
      command,
      kind,
      isProceduralAllowed: flags.procedural === true,
      isBudgetRaise: flags.budget === true,
      bolt,
    },
  });
  switch (name) {
    case "checkpoint": {
      const checkpoint = staticValue(args, "name");
      const label =
        checkpoint === null ? "checkpoint" : `checkpoint ${checkpoint}`;
      return make(
        hasOption(args, "reject") ? `${label} --reject` : label,
        "checkpoint",
      );
    }
    case "lock --upstream":
      return make("lock --upstream", "checkpoint");
    case "resume":
      return hasOption(args, "extra-round")
        ? make("resume --extra-round", "disposition", {
            procedural: true,
            budget: true,
          })
        : make("resume", "disposition", { procedural: true });
    case "budget":
      return make("budget", "disposition", { budget: true });
    case "finding accept":
      return make("finding accept", "disposition");
    case "abort":
      return make("abort", "abort");
    case "conflict resolve": {
      const resolution = optionValue(args, "as");
      if (
        resolution === "test-wrong" ||
        resolution === "implementation-wrong"
      ) {
        return make(`conflict resolve ${resolution}`, "disposition", {
          procedural: true,
        });
      }
      if (resolution === "spec-wrong") {
        return make("conflict resolve spec-wrong", "spec-wrong");
      }
      return {
        ok: false,
        reason: `aidlc-gate conflict resolve needs a static --as test-wrong|implementation-wrong|spec-wrong, got ${resolution === undefined ? "none" : JSON.stringify(resolution)}`,
      };
    }
  }
}
