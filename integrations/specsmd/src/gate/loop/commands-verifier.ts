// EN: Handler of `aidlc-gate verifier check`: one registered verifier against its agent definition and model stage.
// RU: Обработчик `aidlc-gate verifier check`: один зарегистрированный верификатор против определения агента и стадии модели.
import type { CommandContext, CommandOutcome } from "../../shared/cli.js";
import { showToplevel } from "../../shared/git.js";
import { loadBuiltinCatalogue } from "../../models/catalog/catalogue.js";
import { ConfigError } from "../tests/config.js";
import {
  checkVerifier,
  readCustomVerifiersWithProblems,
} from "../verifiers/registry.js";
import { ConditionError } from "./context.js";

export async function runVerifierCheck(
  cmd: CommandContext,
): Promise<CommandOutcome> {
  const id = cmd.requireString("id");
  const root = await showToplevel(cmd.cwd);
  const problems: string[] = [];
  const custom = readCustomVerifiersWithProblems(root, problems);
  if (problems.length > 0) {
    throw new ConfigError(
      `memory-bank/verification.yaml: invalid verifiers:\n- ${problems.join("\n- ")}`,
    );
  }
  const catalogue = loadBuiltinCatalogue(root);
  const missing = checkVerifier({
    root,
    id,
    custom,
    stages: new Set(Object.keys(catalogue.stages)),
  });
  if (missing.length > 0) {
    throw new ConditionError(
      `verifier ${id} is not ready:\n- ${missing.join("\n- ")}`,
    );
  }
  return {
    result: { id, ok: true },
    text: `verifier ${id}: registry entry, agent definition and model stage are in place`,
  };
}
