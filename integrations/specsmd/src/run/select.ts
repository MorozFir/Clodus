// EN: Backend selection by the ordered decision table (`research/backend-decision-table.md`), rows 1-5 and 10-14.
// RU: Выбор бэкенда по упорядоченной таблице решений (`research/backend-decision-table.md`), строки 1-5 и 10-14.
import {
  RunRefusedError,
  type Backend,
  type BackendSetting,
  type OrcaProbeResult,
  type OrcaRequirement,
  type RuleId,
} from "./types.js";

export interface SelectionBolt {
  readonly id: string;
  readonly type: string;
  readonly avgComplexity: number | null;
  readonly storiesCount: number;
}

export interface SelectionInputs {
  // EN: `--backend`, `null` when absent.
  // RU: `--backend`, `null`, если флага нет.
  readonly flag: Backend | null;
  // EN: `execution.backend` of the intent, `null` when unset.
  // RU: `execution.backend` намерения, `null`, если не задан.
  readonly intentSetting: BackendSetting | null;
  // EN: Personal `executor` (`auto` is `null`).
  // RU: Персональный `executor` (`auto` - это `null`).
  readonly personal: "orca" | "subagent" | null;
  // EN: `backend` of `memory-bank/execution.yaml`; a missing file is `auto`.
  // RU: `backend` из `memory-bank/execution.yaml`; отсутствующий файл - `auto`.
  readonly projectSetting: BackendSetting;
  // EN: Client of the `construction.worker` assignment.
  // RU: Клиент назначения `construction.worker`.
  readonly client: string;
  readonly bolt: SelectionBolt;
  readonly orcaRequired: readonly OrcaRequirement[];
  // EN: `--coordinator-mode`, `null` when unknown.
  // RU: `--coordinator-mode`, `null`, если неизвестен.
  readonly coordinatorMode: string | null;
  readonly acceptCoordinatorPrompts: boolean;
  // EN: The model of the assignment is a native model id of the client (the subagent model check of the client
  // EN: descriptor); `false` makes `subagent` unavailable, absent means not checked.
  // RU: Модель назначения - нативный идентификатор модели клиента (проверка модели субагента по описанию клиента);
  // RU: `false` делает `subagent` недоступным, отсутствие означает «не проверялось».
  readonly nativeModel?: boolean;
}

export interface Selection {
  readonly backend: Backend;
  readonly rule: RuleId;
  readonly notes: readonly string[];
}

// EN: The client that has subagents (catalogue `executor_kinds`).
// RU: Клиент, у которого есть субагенты (`executor_kinds` каталога).
export const SUBAGENT_CLIENT = "claude-code";

// EN: Coordinator permission modes that override the `dontAsk` mode of the bolt worker definition.
// RU: Режимы разрешений координатора, перекрывающие режим `dontAsk` определения рабочего болта.
const PROMPTING_MODES: readonly string[] = ["acceptEdits", "auto"];

// EN: Bolt type and thresholds of the row `long-bolt`.
// RU: Тип болта и пороги строки `long-bolt`.
const LONG_BOLT_TYPE = "tdd-verified-construction-bolt";
const LONG_BOLT_COMPLEXITY = 2;
const LONG_BOLT_STORIES = 4;

interface Availability {
  readonly ok: boolean;
  readonly reason: string;
}

// EN: Availability of `subagent` (table section 2); needs no probe.
// RU: Доступность `subagent` (раздел 2 таблицы); проверка не нужна.
function subagentAvailability(inputs: SelectionInputs): Availability {
  if (inputs.client !== SUBAGENT_CLIENT) {
    return {
      ok: false,
      reason: `client ${inputs.client} has no subagent executor kind`,
    };
  }
  if (inputs.nativeModel === false) {
    return {
      ok: false,
      reason: "the model is not accepted by a native subagent of the client",
    };
  }
  const mode = inputs.coordinatorMode;
  if (
    mode !== null &&
    PROMPTING_MODES.includes(mode) &&
    !inputs.acceptCoordinatorPrompts
  ) {
    return {
      ok: false,
      reason: `the coordinator permission mode ${mode} lets a subagent prompt; set accept_coordinator_prompts in memory-bank/execution.yaml to accept it`,
    };
  }
  return { ok: true, reason: "" };
}

/**
 * EN: First matching row of the table: `flag`, `intent-setting`, `personal-override`, `project-setting` (only when the
 * EN: intent sets no value), `non-claude-client`, `survive-restart`, `visible-terminal`, `long-bolt` (fallback
 * EN: `subagent-fallback`), `short-bolt` (fallback to `orca`). `probe` runs at most once and only when a row needs Orca;
 * EN: a row whose backend is unavailable without a fallback is a `RunRefusedError` (exit 3) naming the row and the
 * EN: reason. `session` comes only from the flag or an explicit setting.
 * RU: Первая подходящая строка таблицы: `flag`, `intent-setting`, `personal-override`, `project-setting` (только если
 * RU: намерение не задает значения), `non-claude-client`, `survive-restart`, `visible-terminal`, `long-bolt` (запасной
 * RU: `subagent-fallback`), `short-bolt` (запасной `orca`). `probe` выполняется не более одного раза и только если
 * RU: строке нужен Orca; строка, бэкенд которой недоступен без запасного варианта, - `RunRefusedError` (код 3) с именем
 * RU: строки и причиной. `session` выбирается только флагом или явной настройкой.
 */
export async function selectBackend(
  inputs: SelectionInputs,
  probe: () => Promise<OrcaProbeResult>,
): Promise<Selection> {
  let probed: Promise<OrcaProbeResult> | undefined;
  const orca = async (): Promise<Availability & { notes: string[] }> => {
    probed ??= probe();
    const result = await probed;
    const ok = result.reachable && !result.callerIsWorker;
    return {
      ok,
      reason: result.notes.join("; "),
      notes: [...result.notes],
    };
  };
  const subagent = subagentAvailability(inputs);
  const refuse = (rule: RuleId, backend: Backend, reason: string): never => {
    throw new RunRefusedError(
      `bolt ${inputs.bolt.id}: rule ${rule} selects backend ${backend}, which is unavailable: ${reason === "" ? "no reason given" : reason}`,
    );
  };

  const forced = async (backend: Backend, rule: RuleId): Promise<Selection> => {
    if (backend === "session") {
      return { backend, rule, notes: [] };
    }
    if (backend === "subagent") {
      return subagent.ok
        ? { backend, rule, notes: [] }
        : refuse(rule, backend, subagent.reason);
    }
    const available = await orca();
    return available.ok
      ? { backend, rule, notes: available.notes }
      : refuse(rule, backend, available.reason);
  };
  const explicit = (value: BackendSetting | null): value is Backend =>
    value !== null && value !== "auto";

  if (inputs.flag !== null) {
    return forced(inputs.flag, "flag");
  }
  if (explicit(inputs.intentSetting)) {
    return forced(inputs.intentSetting, "intent-setting");
  }
  if (inputs.personal !== null) {
    return forced(inputs.personal, "personal-override");
  }
  if (inputs.intentSetting === null && explicit(inputs.projectSetting)) {
    return forced(inputs.projectSetting, "project-setting");
  }
  if (inputs.client !== SUBAGENT_CLIENT) {
    return forced("orca", "non-claude-client");
  }
  for (const required of ["survive-restart", "visible-terminal"] as const) {
    if (inputs.orcaRequired.includes(required)) {
      return forced("orca", required);
    }
  }
  const { bolt } = inputs;
  const long =
    bolt.type === LONG_BOLT_TYPE &&
    ((bolt.avgComplexity ?? 0) >= LONG_BOLT_COMPLEXITY ||
      bolt.storiesCount >= LONG_BOLT_STORIES);
  if (long) {
    const available = await orca();
    if (available.ok) {
      return { backend: "orca", rule: "long-bolt", notes: available.notes };
    }
    if (subagent.ok) {
      return {
        backend: "subagent",
        rule: "subagent-fallback",
        notes: available.notes,
      };
    }
    return refuse(
      "long-bolt",
      "orca",
      `${available.reason}; fallback subagent: ${subagent.reason}`,
    );
  }
  if (subagent.ok) {
    return { backend: "subagent", rule: "short-bolt", notes: [] };
  }
  const available = await orca();
  if (available.ok) {
    return {
      backend: "orca",
      rule: "short-bolt",
      notes: [`subagent unavailable: ${subagent.reason}`, ...available.notes],
    };
  }
  return refuse(
    "short-bolt",
    "subagent",
    `${subagent.reason}; fallback orca: ${available.reason}; run it with --backend session (backend: session) to execute it in the coordinator session`,
  );
}
