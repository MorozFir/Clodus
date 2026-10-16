// EN: Rules of the `Agent` tool call: the model and effort of an `aidlc-*` role follow the resolved assignment.
// RU: Правила вызова инструмента `Agent`: модель и усилие роли `aidlc-*` следуют разрешенному назначению.
import { catalogueStageKeys } from "../models/catalog/catalogue.js";
import { contextFor, loadLayers } from "../models/cli/context.js";
import { resolveForCommand } from "../models/cli/resolve.js";
import { nativeModelPattern } from "../models/delegate/executor.js";
import { effectiveProfile } from "../models/resolve/resolve.js";
import type { Assignment } from "../models/resolve/types.js";
import type { GuardView } from "./active.js";
import {
  ALLOW,
  deny,
  type Decision,
  type HookDecision,
  type HookInput,
} from "./types.js";

const ROLE_PREFIX = "aidlc-";

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const show = (value: unknown): string =>
  typeof value === "string" ? value : JSON.stringify(value);

/**
 * EN: Allows, completes (`updatedInput`) or denies an `Agent` call of an `aidlc-*` role while a bolt is active.
 * RU: Разрешает, дополняет (`updatedInput`) или запрещает вызов `Agent` роли `aidlc-*` при активном болте.
 */
export async function checkAgentCall(
  input: HookInput,
  root: string,
  views: readonly GuardView[],
  resolve: typeof resolveForCommand = resolveForCommand,
): Promise<HookDecision> {
  const type = input.toolInput["subagent_type"];
  const first = views[0];
  if (
    input.toolName !== "Agent" ||
    typeof type !== "string" ||
    !type.startsWith(ROLE_PREFIX) ||
    first === undefined
  ) {
    return ALLOW;
  }
  const stage = `verify.${type.slice(ROLE_PREFIX.length)}`;
  const cannot = (bolt: string, error: unknown): Decision =>
    deny(
      `aidlc-hook: cannot resolve the model of ${type} for bolt ${bolt}: ${messageOf(error)}`,
    );
  let layers;
  try {
    layers = loadLayers(root);
  } catch (error) {
    return cannot(first.bolt, error);
  }
  if (!catalogueStageKeys(layers.catalogue).has(stage)) {
    return ALLOW;
  }
  const resolveBolt = async (
    view: GuardView,
  ): Promise<Assignment | Decision> => {
    try {
      return await resolve({
        cwd: root,
        stage,
        bolt: view.bolt,
        client: undefined,
      });
    } catch (error) {
      return cannot(view.bolt, error);
    }
  };
  const reference = await resolveBolt(first);
  if ("kind" in reference) {
    return reference;
  }
  for (const view of views.slice(1)) {
    const other = await resolveBolt(view);
    if ("kind" in other) {
      return other;
    }
    if (
      other.model !== reference.model ||
      other.client_effort !== reference.client_effort
    ) {
      return deny(
        `${type} would run on different models for the active bolts: ${first.bolt} -> model ${reference.model} effort ${show(reference.client_effort)}, ${view.bolt} -> model ${other.model} effort ${show(other.client_effort)}`,
      );
    }
  }
  const model = reference.model;
  const profile = effectiveProfile(
    contextFor(layers, reference.client),
    reference.client,
  );
  if (nativeModelPattern(profile)?.test(model) !== true) {
    return deny(
      `${type} needs model ${model} (bolt ${first.bolt}, stage ${stage}), which a native subagent cannot use; run the stage in an Orca worker`,
    );
  }
  const effort = reference.client_effort;
  const given = input.toolInput;
  if (given["model"] !== undefined && given["model"] !== model) {
    return deny(
      `${type} must run on model ${model} (bolt ${first.bolt}, stage ${stage}); got ${show(given["model"])}`,
    );
  }
  if (
    effort !== null &&
    given["effort"] !== undefined &&
    given["effort"] !== effort
  ) {
    return deny(
      `${type} must run with effort ${effort} (bolt ${first.bolt}, stage ${stage}); got ${show(given["effort"])}`,
    );
  }
  const complete =
    given["model"] === model && (effort === null || given["effort"] === effort);
  if (complete) {
    return ALLOW;
  }
  return {
    kind: "update",
    updatedInput: {
      ...given,
      model,
      ...(effort === null ? {} : { effort }),
    },
  };
}
