// EN: Routing step of resolution: simple listed stages go to a free `opencode` model, everything else stays ordinary.
// RU: Шаг маршрутизации разрешения: простые стадии из списка идут на бесплатную модель `opencode`, остальное - обычный результат.
import { defaultFreeRouting } from "../config/free-routing.js";
import { FREE_TIER } from "../config/scales.js";
import { readCooldown } from "../state/cooldown.js";
import { filterCandidates } from "./constraints.js";
import { resolveStage } from "./resolve.js";
import type { Assignment, ResolveContext } from "./types.js";

export const FREE_CLIENT = "opencode";
export const TDD_BOLT_TYPE = "tdd-verified-construction-bolt";
export const TDD_EXCLUDED_STAGES: readonly string[] = ["construction.worker"];

export type RoutingReason =
  | "routed"
  | "disabled"
  | "complexity"
  | "not-listed"
  | "excluded"
  | "no-free-model"
  | "client-unavailable"
  | "cooldown";

export interface Routing {
  readonly routed: boolean;
  readonly reason: RoutingReason;
  readonly blocked_until: string | null;
}

export interface RoutedResult {
  readonly assignment: Assignment;
  readonly routing: Routing;
}

export interface RouteOptions {
  // EN: Project root of the state file; without it no cooldown applies.
  // RU: Корень проекта с файлом состояния; без него пауза не действует.
  readonly root?: string;
  readonly now?: Date;
}

const plain = (
  reason: RoutingReason,
  until: string | null = null,
): Routing => ({
  routed: false,
  reason,
  blocked_until: until,
});

/**
 * EN: The ordinary assignment, or an `opencode` one when every routing condition holds; `resolveStage` is untouched.
 * RU: Обычное назначение или назначение `opencode`, когда выполнены все условия маршрутизации; `resolveStage` не меняется.
 */
export function resolveRouted(
  context: ResolveContext,
  stage: string,
  options: RouteOptions = {},
): RoutedResult {
  const ordinary = resolveStage(context, stage);
  const rules = context.project.free_routing ?? defaultFreeRouting();
  const skip = (routing: Routing): RoutedResult => ({
    assignment: ordinary,
    routing,
  });
  if (!rules.enabled || ordinary.source === "frozen") {
    return skip(plain("disabled"));
  }
  if (context.bolt?.complexity.level !== "low") {
    return skip(plain("complexity"));
  }
  if (!rules.stages.includes(stage)) {
    return skip(plain("not-listed"));
  }
  if (
    context.bolt.type === TDD_BOLT_TYPE &&
    TDD_EXCLUDED_STAGES.includes(stage)
  ) {
    return skip(plain("excluded"));
  }
  const descriptor = Object.hasOwn(context.catalogue.clients, FREE_CLIENT)
    ? context.catalogue.clients[FREE_CLIENT]
    : undefined;
  if (
    descriptor === undefined ||
    !descriptor.executor_kinds.includes("orca") ||
    context.personal.executor === "subagent"
  ) {
    return skip(plain("client-unavailable"));
  }
  const entry = Object.hasOwn(context.project.clients, FREE_CLIENT)
    ? context.project.clients[FREE_CLIENT]?.tiers[FREE_TIER]
    : undefined;
  const discovered = entry?.unsupported === true ? [] : (entry?.models ?? []);
  // EN: A chosen list keeps its order and only the models discovery still reports.
  // RU: Выбранный список сохраняет свой порядок и только модели, которые еще сообщает обнаружение.
  const free =
    rules.models === null
      ? discovered
      : rules.models.filter((id) => discovered.includes(id));
  const model = filterCandidates(free, context.project, context.personal)[0];
  if (model === undefined) {
    return skip(plain("no-free-model"));
  }
  if (options.root !== undefined) {
    const block = readCooldown(options.root, options.now ?? new Date());
    if (block !== null) {
      return skip(plain("cooldown", block.blocked_until));
    }
  }
  return {
    assignment: {
      ...ordinary,
      client: FREE_CLIENT,
      model,
      client_effort: null,
      provenance: { ...ordinary.provenance, model: "profile" },
      notes: [...ordinary.notes, "free routing: opencode, no effort"],
      source: "resolved",
    },
    routing: { routed: true, reason: "routed", blocked_until: null },
  };
}
