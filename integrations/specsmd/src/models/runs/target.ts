// EN: Target of a command: exactly one of a bolt and an intent, with a plain id (decision D4).
// RU: Цель команды: ровно один из болта и интента с простым идентификатором (решение D4).
import { checkBoltId } from "../cli/context.js";
import { ModelsInputError } from "../cli/errors.js";

const INTENT_ID = /^[a-z0-9][a-z0-9-]*$/;

export type Target = { readonly bolt: string } | { readonly intent: string };

/**
 * EN: The target named by `--bolt` or `--intent`; none or both is a `ModelsInputError`.
 * RU: Цель, заданная `--bolt` или `--intent`; отсутствие или обе сразу - `ModelsInputError`.
 */
export function parseTarget(
  bolt: string | undefined,
  intent: string | undefined,
): Target {
  if (bolt !== undefined && intent === undefined) {
    return { bolt: checkBoltId(bolt) };
  }
  if (intent !== undefined && bolt === undefined) {
    if (!INTENT_ID.test(intent)) {
      throw new ModelsInputError(
        `invalid intent id ${JSON.stringify(intent)}; expected lower-case letters, digits and dashes`,
      );
    }
    return { intent };
  }
  throw new ModelsInputError("exactly one of --bolt and --intent is required");
}
