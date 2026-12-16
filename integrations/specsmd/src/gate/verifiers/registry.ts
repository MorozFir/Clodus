// EN: Registry of verifier roles: the built-in roles, the custom entries of `memory-bank/verification.yaml`, ordering and
// EN: per-bolt selection. Pure functions; the callers wrap the returned problems into their own error types.
// RU: Реестр ролей верификаторов: встроенные роли, пользовательские записи `memory-bank/verification.yaml`, порядок и
// RU: выбор ролей для болта. Чистые функции; вызывающий код оборачивает возвращенные проблемы в свои типы ошибок.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";

// EN: Built-in roles in their canonical order, with the agent type of each.
// RU: Встроенные роли в каноническом порядке с типом агента каждой.
export const BUILTIN_VERIFIERS = [
  { id: "security", agent: "aidlc-security-verifier" },
  { id: "functional", agent: "aidlc-functional-verifier" },
  { id: "edge-case", agent: "aidlc-edge-case-auditor" },
] as const;

export const BUILTIN_ROLES: readonly string[] = BUILTIN_VERIFIERS.map(
  (verifier) => verifier.id,
);

// EN: Ids a custom verifier may not take: the built-in roles and the other reporters of the loop.
// RU: Идентификаторы, недоступные пользовательскому верификатору: встроенные роли и другие источники замечаний цикла.
export const RESERVED_ROLE_IDS: readonly string[] = [
  ...BUILTIN_ROLES,
  "refuter",
  "gate",
];

// EN: Default of `required_roles`.
// RU: Значение `required_roles` по умолчанию.
export const DEFAULT_REQUIRED_ROLES: readonly string[] = ["security"];

// EN: Role id: lower-case kebab segments, the same alphabet as a catalogue stage segment.
// RU: Идентификатор роли: сегменты в нижнем регистре через дефис, тот же алфавит, что у сегмента стадии каталога.
export const ROLE_ID_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const AGENT_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

// EN: Tools a verifier agent definition may declare (the read-only tools of the verifier protocol and `Write` for its
// EN: single output file).
// RU: Инструменты, которые может объявлять определение агента-верификатора (инструменты только для чтения из протокола
// RU: верификаторов и `Write` для единственного выходного файла).
export const VERIFIER_TOOLS: readonly string[] = [
  "Read",
  "Grep",
  "Glob",
  "Bash",
  "Write",
];

export interface CustomVerifier {
  readonly id: string;
  readonly agent: string;
  readonly description: string;
}

// EN: Verifier roles of one bolt: the custom entries of the registry and the selected roles in canonical order.
// RU: Роли верификаторов одного болта: пользовательские записи реестра и выбранные роли в каноническом порядке.
export interface VerifierSelection {
  readonly custom: readonly CustomVerifier[];
  readonly roles: readonly string[];
  // EN: Developer who selected the roles (`verification.roles_selected_by`); absent in older snapshots.
  // RU: Разработчик, выбравший роли (`verification.roles_selected_by`); отсутствует в старых снимках.
  readonly roles_selected_by?: string;
}

// EN: Values of `roles_selected_by` that name no person; compared after trim, case-insensitively.
// RU: Значения `roles_selected_by`, не называющие человека; сравниваются после trim без учета регистра.
export const RESERVED_SELECTORS: readonly string[] = [
  "coordinator",
  "agent",
  "worker",
  "auto",
  "default",
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * EN: Order of two role ids: built-ins in canonical order first, then custom ids alphabetically.
 * RU: Порядок двух идентификаторов ролей: сначала встроенные в каноническом порядке, затем пользовательские по алфавиту.
 */
export function compareRoles(a: string, b: string): number {
  const left = BUILTIN_ROLES.indexOf(a);
  const right = BUILTIN_ROLES.indexOf(b);
  if (left !== -1 || right !== -1) {
    if (left === -1) {
      return 1;
    }
    if (right === -1) {
      return -1;
    }
    return left - right;
  }
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * EN: Role ids without duplicates in canonical order.
 * RU: Идентификаторы ролей без повторов в каноническом порядке.
 */
export function orderRoles(roles: Iterable<string>): string[] {
  return [...new Set(roles)].sort(compareRoles);
}

/**
 * EN: Validates the `verifiers` list of the project config; every problem is appended to `problems` as `path: message`.
 * RU: Проверяет список `verifiers` конфигурации проекта; каждая проблема добавляется в `problems` как `path: message`.
 */
export function parseCustomVerifiers(
  value: unknown,
  path: string,
  problems: string[],
): CustomVerifier[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    problems.push(`${path}: must be an array`);
    return [];
  }
  const builtinAgents = BUILTIN_VERIFIERS.map((verifier) => verifier.agent);
  const ids = new Set<string>();
  const agents = new Set<string>(builtinAgents);
  const result: CustomVerifier[] = [];
  value.forEach((item: unknown, index) => {
    const at = `${path}[${String(index)}]`;
    if (!isRecord(item)) {
      problems.push(`${at}: must be an object with id, agent and description`);
      return;
    }
    for (const key of Object.keys(item)) {
      if (!["id", "agent", "description"].includes(key)) {
        problems.push(`${at}.${key}: unknown key`);
      }
    }
    const { id, agent, description } = item;
    let valid = true;
    if (typeof id !== "string" || !ROLE_ID_PATTERN.test(id)) {
      problems.push(`${at}.id: must be a kebab-case id`);
      valid = false;
    } else if (RESERVED_ROLE_IDS.includes(id)) {
      problems.push(
        `${at}.id: "${id}" is a built-in or reserved role and cannot be redefined`,
      );
      valid = false;
    } else if (ids.has(id)) {
      problems.push(`${at}.id: duplicate verifier id "${id}"`);
      valid = false;
    }
    if (typeof agent !== "string" || !AGENT_PATTERN.test(agent)) {
      problems.push(`${at}.agent: must be an agent definition name`);
      valid = false;
    } else if (agents.has(agent)) {
      problems.push(`${at}.agent: "${agent}" is already used by a verifier`);
      valid = false;
    }
    if (typeof description !== "string" || description.trim() === "") {
      problems.push(`${at}.description: must be a non-empty string`);
      valid = false;
    }
    if (valid) {
      ids.add(id as string);
      agents.add(agent as string);
      result.push({
        id: id as string,
        agent: agent as string,
        description: description as string,
      });
    }
  });
  return result;
}

/**
 * EN: Selected roles of a loop snapshot; the three built-ins for a snapshot written before the registry.
 * RU: Выбранные роли снимка цикла; три встроенные роли для снимка, записанного до реестра.
 */
export function selectedRolesOf(config: {
  readonly verifiers?: VerifierSelection;
}): readonly string[] {
  return config.verifiers?.roles ?? BUILTIN_ROLES;
}

/**
 * EN: Custom verifiers of a loop snapshot.
 * RU: Пользовательские верификаторы снимка цикла.
 */
export function customVerifiersOf(config: {
  readonly verifiers?: VerifierSelection;
}): readonly CustomVerifier[] {
  return config.verifiers?.custom ?? [];
}

/**
 * EN: Ids of every registered role: the built-ins and the custom entries.
 * RU: Идентификаторы всех зарегистрированных ролей: встроенные и пользовательские.
 */
export function registeredRoles(custom: readonly CustomVerifier[]): string[] {
  return orderRoles([...BUILTIN_ROLES, ...custom.map((entry) => entry.id)]);
}

/**
 * EN: Validates a list of role ids against the registry: non-empty, strings, registered; returns the ordered list.
 * RU: Проверяет список идентификаторов ролей по реестру: непустой, строки, зарегистрированы; возвращает упорядоченный список.
 */
export function checkRoleList(
  value: unknown,
  path: string,
  custom: readonly CustomVerifier[],
  problems: string[],
): string[] {
  if (
    !Array.isArray(value) ||
    value.some((item) => typeof item !== "string" || item === "")
  ) {
    problems.push(`${path}: must be an array of role ids`);
    return [];
  }
  if (value.length === 0) {
    problems.push(`${path}: must not be empty`);
    return [];
  }
  const registered = registeredRoles(custom);
  const unknown = (value as string[]).filter((id) => !registered.includes(id));
  for (const id of new Set(unknown)) {
    problems.push(
      `${path}: role "${id}" is not registered (registered: ${registered.join(", ")})`,
    );
  }
  return orderRoles(value as string[]);
}

/**
 * EN: Selected roles of a bolt: `requested` (the `verification.roles` of `bolt.md`); there is no fallback. The selection
 * EN: must be present, non-empty, registered and contain every required role. Returns the roles in canonical order.
 * RU: Выбранные роли болта: `requested` (`verification.roles` из `bolt.md`); подстановки по умолчанию нет. Выбор должен
 * RU: быть задан, непуст, зарегистрирован и содержать каждую обязательную роль. Возвращает роли в каноническом порядке.
 */
export function selectRoles(input: {
  readonly custom: readonly CustomVerifier[];
  readonly requiredRoles: readonly string[];
  readonly requested: unknown;
}): { roles: string[]; problems: string[] } {
  const problems: string[] = [];
  if (input.requested === undefined) {
    problems.push(
      "verification.roles: missing in bolt.md; the developer selects the verifier roles at bolt planning",
    );
    return { roles: [], problems };
  }
  const roles = checkRoleList(input.requested, "roles", input.custom, problems);
  if (problems.length === 0) {
    for (const required of input.requiredRoles) {
      if (!roles.includes(required)) {
        problems.push(
          `roles: required role "${required}" is missing from the selection (required_roles: ${input.requiredRoles.join(", ")})`,
        );
      }
    }
  }
  return { roles, problems };
}

/**
 * EN: Validates `verification.roles_selected_by`: a non-empty string that is not a reserved value.
 * RU: Проверяет `verification.roles_selected_by`: непустая строка, не являющаяся зарезервированным значением.
 */
export function checkSelector(value: unknown, problems: string[]): string {
  const name = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (name === "" || RESERVED_SELECTORS.includes(name)) {
    problems.push(
      `verification.roles_selected_by: must name the developer who selected the roles at bolt planning (empty and ${RESERVED_SELECTORS.join(", ")} are refused)`,
    );
    return "";
  }
  return value as string;
}

/**
 * EN: Custom verifiers of `<root>/memory-bank/verification.yaml`; an absent or unreadable file or an invalid list gives none
 * EN: (the gate reports an invalid config itself).
 * RU: Пользовательские верификаторы из `<root>/memory-bank/verification.yaml`; отсутствующий или нечитаемый файл и
 * RU: неверный список дают пустой результат (неверную конфигурацию сообщает сам gate).
 */
export function readCustomVerifiers(root: string): CustomVerifier[] {
  const problems: string[] = [];
  const list = readCustomVerifiersWithProblems(root, problems);
  return problems.length === 0 ? list : [];
}

export function readCustomVerifiersWithProblems(
  root: string,
  problems: string[],
): CustomVerifier[] {
  const file = join(root, "memory-bank", "verification.yaml");
  if (!existsSync(file)) {
    return [];
  }
  let raw: unknown;
  try {
    raw = parseYaml(readFileSync(file, "utf8"));
  } catch (error) {
    problems.push(`${file}: ${(error as Error).message}`);
    return [];
  }
  return isRecord(raw)
    ? parseCustomVerifiers(raw["verifiers"], "verifiers", problems)
    : [];
}

/**
 * EN: Agent type of a role of the selection: the built-in agent or the registered custom agent; `undefined` when unknown.
 * RU: Тип агента роли выбора: встроенный или зарегистрированный пользовательский агент; `undefined`, если роль неизвестна.
 */
export function agentOfRole(
  id: string,
  custom: readonly CustomVerifier[],
): string | undefined {
  return (
    BUILTIN_VERIFIERS.find((verifier) => verifier.id === id)?.agent ??
    custom.find((entry) => entry.id === id)?.agent
  );
}

/**
 * EN: Role id of an agent type among the custom entries; `null` when none registers it.
 * RU: Идентификатор роли для типа агента среди пользовательских записей; `null`, если ни одна запись его не регистрирует.
 */
export function customRoleOfAgent(
  agentType: string,
  custom: readonly CustomVerifier[],
): string | null {
  return custom.find((entry) => entry.agent === agentType)?.id ?? null;
}

// EN: `tools:` of the frontmatter of an agent definition as a list (comma separated line or YAML list); `null` when absent.
// RU: `tools:` из frontmatter определения агента как список (строка через запятую или список YAML); `null`, если ключа нет.
function declaredTools(text: string): string[] | null {
  const front = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1];
  if (front === undefined) {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = parseYaml(front);
  } catch {
    return null;
  }
  const tools = isRecord(parsed) ? parsed["tools"] : undefined;
  if (typeof tools === "string") {
    return tools
      .split(",")
      .map((tool) => tool.trim())
      .filter((tool) => tool !== "");
  }
  return Array.isArray(tools)
    ? tools.filter((tool): tool is string => typeof tool === "string")
    : null;
}

/**
 * EN: Problems of a registered verifier: the registry entry, its agent definition, the model stage and the declared tools.
 * EN: Empty when everything is in place.
 * RU: Проблемы зарегистрированного верификатора: запись реестра, определение агента, стадия модели и объявленные
 * RU: инструменты. Пусто, если все на месте.
 */
export function checkVerifier(input: {
  readonly root: string;
  readonly id: string;
  readonly custom: readonly CustomVerifier[];
  readonly stages: ReadonlySet<string>;
}): string[] {
  const agent = agentOfRole(input.id, input.custom);
  if (agent === undefined) {
    return [`registry entry: verifier "${input.id}" is not registered`];
  }
  const problems: string[] = [];
  const file = join(input.root, ".claude", "agents", `${agent}.md`);
  if (!existsSync(file)) {
    problems.push(
      `agent definition: .claude/agents/${agent}.md does not exist`,
    );
  } else {
    const tools = declaredTools(readFileSync(file, "utf8"));
    if (tools === null) {
      problems.push(
        `agent definition: .claude/agents/${agent}.md declares no tools (allowed: ${VERIFIER_TOOLS.join(", ")})`,
      );
    } else {
      const extra = tools.filter((tool) => !VERIFIER_TOOLS.includes(tool));
      if (extra.length > 0) {
        problems.push(
          `agent definition: .claude/agents/${agent}.md declares tools beyond the read-only tools and Write: ${extra.join(", ")}`,
        );
      }
    }
  }
  const builtin = BUILTIN_ROLES.includes(input.id);
  const stage = builtin
    ? `verify.${agent.replace(/^aidlc-/, "")}`
    : `verify.${input.id}`;
  if (!input.stages.has(stage)) {
    problems.push(`model stage: ${stage} does not exist in the catalogue`);
  }
  return problems;
}
