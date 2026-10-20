// EN: Bolt DAG of an intent from `requires_bolts` and `enables_bolts`: nodes, edges, waves by longest path, overlaps and
// EN: notes; cycles and missing bolts are refused (exit 3).
// RU: DAG болтов интента из `requires_bolts` и `enables_bolts`: узлы, ребра, волны по длиннейшему пути, пересечения и
// RU: заметки; циклы и отсутствующие болты отклоняются (код 3).
import { NotImplementedError } from "./errors.js";
import type { BoltNode, Plan } from "./types.js";

/**
 * EN: The bolts of `intent` in `root`, sorted by id. Refusals (exit 3): no intent directory ("no bolts found for intent
 * EN: <id>"), `requires_bolts` that is not a list of strings (the message of `aidlc-git bolt start`), a required id
 * EN: without `memory-bank/bolts/<id>/bolt.md` (naming the bolt and the missing id), an invalid `owned_paths` entry.
 * EN: A required id of a bolt of another intent is kept in `requires` (stub).
 * RU: Болты интента `intent` в `root`, отсортированные по id. Отказы (код 3): нет каталога интента ("no bolts found for
 * RU: intent <id>"), `requires_bolts` не список строк (сообщение `aidlc-git bolt start`), требуемый id без
 * RU: `memory-bank/bolts/<id>/bolt.md` (с именем болта и отсутствующего id), неверная запись `owned_paths`.
 * RU: Требуемый id болта другого интента остается в `requires` (заглушка).
 */
export function readIntentBolts(
  _root: string,
  _intent: string,
): Promise<BoltNode[]> {
  return Promise.reject(new NotImplementedError("readIntentBolts"));
}

/**
 * EN: The plan of the nodes; `integrated` holds the integrated bolt ids. Required ids that are not nodes (bolts of
 * EN: another intent) are not part of the waves. A cycle is refused (exit 3) with its path `A -> B -> A` (stub).
 * RU: План узлов; `integrated` содержит id интегрированных болтов. Требуемые id, не являющиеся узлами (болты другого
 * RU: интента), не входят в волны. Цикл отклоняется (код 3) с путем `A -> B -> A` (заглушка).
 */
export function buildPlan(
  _nodes: readonly BoltNode[],
  _integrated: ReadonlySet<string>,
): Plan {
  throw new NotImplementedError("buildPlan");
}
