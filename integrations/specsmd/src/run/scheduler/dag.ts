// EN: Bolt DAG of an intent from `requires_bolts` and `enables_bolts`: nodes, edges, waves by longest path, overlaps and
// EN: notes; cycles and missing bolts are refused (exit 3).
// RU: DAG болтов интента из `requires_bolts` и `enables_bolts`: узлы, ребра, волны по длиннейшему пути, пересечения и
// RU: заметки; циклы и отсутствующие болты отклоняются (код 3).
import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { readBoltRecord } from "../../git/commands/commit-files.js";
import { readFrontmatter } from "../../shared/frontmatter.js";
import { RefusalError } from "./errors.js";
import { assertOwnedPath, boltsOverlap } from "./overlap.js";
import type {
  BoltNode,
  Plan,
  PlanBolt,
  PlanEdge,
  PlanOverlap,
} from "./types.js";

/** EN: A kebab-case identifier. RU: Идентификатор в kebab-case. */
export const IDENTIFIER = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

const boltFile = (id: string): string => `memory-bank/bolts/${id}/bolt.md`;

// EN: A list of strings from a frontmatter value; any other shape is refused with the message of `aidlc-git bolt start`.
// RU: Список строк из значения frontmatter; любая другая форма отклоняется сообщением `aidlc-git bolt start`.
function stringList(value: unknown, key: string, id: string): string[] {
  if (value === undefined || value === null) {
    return [];
  }
  if (
    !Array.isArray(value) ||
    !value.every((item): item is string => typeof item === "string")
  ) {
    throw new RefusalError(`bolt ${id}: ${key} must be a list of bolt ids`);
  }
  return value;
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * EN: The bolts of `intent` in `root`, sorted by id. Refusals (exit 3): no intent directory ("no bolts found for intent
 * EN: <id>"), `requires_bolts` that is not a list of strings (the message of `aidlc-git bolt start`), a required id
 * EN: without `memory-bank/bolts/<id>/bolt.md` (naming the bolt and the missing id), an invalid `owned_paths` entry.
 * EN: A required id of a bolt of another intent is kept in `requires`.
 * RU: Болты интента `intent` в `root`, отсортированные по id. Отказы (код 3): нет каталога интента ("no bolts found for
 * RU: intent <id>"), `requires_bolts` не список строк (сообщение `aidlc-git bolt start`), требуемый id без
 * RU: `memory-bank/bolts/<id>/bolt.md` (с именем болта и отсутствующего id), неверная запись `owned_paths`.
 * RU: Требуемый id болта другого интента остается в `requires`.
 */
export async function readIntentBolts(
  root: string,
  intent: string,
): Promise<BoltNode[]> {
  if (!(await exists(join(root, "memory-bank", "intents", intent)))) {
    throw new RefusalError(`no bolts found for intent ${intent}`);
  }
  let names: string[];
  try {
    names = await readdir(join(root, "memory-bank", "bolts"));
  } catch {
    names = [];
  }
  const nodes: BoltNode[] = [];
  for (const name of names
    .filter((item) => IDENTIFIER.test(item))
    .sort(compare)) {
    // EN: A directory without a `bolt.md` names no bolt of the intent; a `bolt.md` that cannot be read is refused.
    // RU: Каталог без `bolt.md` не называет болт интента; `bolt.md`, который нельзя прочитать, отклоняется.
    if (!(await exists(join(root, boltFile(name))))) {
      continue;
    }
    let document: Awaited<ReturnType<typeof readFrontmatter>>;
    try {
      document = await readFrontmatter(join(root, boltFile(name)));
    } catch (error) {
      throw new RefusalError(
        `bolt ${name}: cannot read ${boltFile(name)}: ${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      );
    }
    if (document.get("intent") !== intent) {
      continue;
    }
    const record = await readBoltRecord(root, name);
    if (record === undefined) {
      continue;
    }
    const required = stringList(
      document.get("requires_bolts"),
      "requires_bolts",
      name,
    );
    const enables = stringList(
      document.get("enables_bolts"),
      "enables_bolts",
      name,
    );
    const notes: string[] = [];
    const requires: string[] = [];
    for (const id of required) {
      if (requires.includes(id)) {
        notes.push(`duplicate-requires:${id}`);
      } else {
        requires.push(id);
      }
    }
    const type = document.get("type");
    const stage = document.get("current_stage");
    nodes.push({
      id: name,
      intent,
      unit: record.unit,
      type: typeof type === "string" ? type : "",
      status: record.status ?? "",
      stage: typeof stage === "string" ? stage : null,
      requires,
      enables,
      ownedPaths: record.ownedPaths.map((entry) => assertOwnedPath(entry)),
      notes,
    });
  }
  const ids = new Set(nodes.map((node) => node.id));
  for (const node of nodes) {
    for (const id of node.requires) {
      if (ids.has(id)) {
        continue;
      }
      if (!IDENTIFIER.test(id)) {
        throw new RefusalError(
          `bolt ${node.id}: required bolt id ${JSON.stringify(id)} is not a kebab-case identifier`,
        );
      }
      if (!(await exists(join(root, boltFile(id))))) {
        throw new RefusalError(
          `bolt ${node.id} requires ${id}, but ${boltFile(id)} does not exist`,
        );
      }
    }
  }
  return nodes;
}

// EN: The first cycle as a path `A -> B -> A` following "requires" from the smallest id, or undefined.
// RU: Первый цикл в виде пути `A -> B -> A` по связям "требует" от наименьшего id либо undefined.
function findCycle(
  ids: readonly string[],
  prerequisites: ReadonlyMap<string, readonly string[]>,
): string[] | undefined {
  const done = new Set<string>();
  const path: string[] = [];
  const onPath = new Set<string>();
  const visit = (id: string): string[] | undefined => {
    if (onPath.has(id)) {
      return [...path.slice(path.indexOf(id)), id];
    }
    if (done.has(id)) {
      return undefined;
    }
    path.push(id);
    onPath.add(id);
    for (const next of prerequisites.get(id) ?? []) {
      const cycle = visit(next);
      if (cycle !== undefined) {
        return cycle;
      }
    }
    path.pop();
    onPath.delete(id);
    done.add(id);
    return undefined;
  };
  for (const id of ids) {
    const cycle = visit(id);
    if (cycle !== undefined) {
      return cycle;
    }
  }
  return undefined;
}

/**
 * EN: The plan of the nodes; `integrated` holds the integrated bolt ids. Required ids that are not nodes (bolts of
 * EN: another intent) are not part of the waves. A cycle is refused (exit 3) with its path `A -> B -> A`.
 * RU: План узлов; `integrated` содержит id интегрированных болтов. Требуемые id, не являющиеся узлами (болты другого
 * RU: интента), не входят в волны. Цикл отклоняется (код 3) с путем `A -> B -> A`.
 */
export function buildPlan(
  nodes: readonly BoltNode[],
  integrated: ReadonlySet<string>,
): Plan {
  const sorted = [...nodes].sort((a, b) => compare(a.id, b.id));
  const ids = sorted.map((node) => node.id);
  const known = new Set(ids);
  const notes = new Set<string>();
  const edgeKeys = new Map<string, PlanEdge>();
  const prerequisites = new Map<string, string[]>();
  const addEdge = (from: string, to: string): void => {
    edgeKeys.set(`${from}\0${to}`, { from, to });
    const list = prerequisites.get(to) ?? [];
    if (!list.includes(from)) {
      list.push(from);
      list.sort(compare);
    }
    prerequisites.set(to, list);
  };
  const byId = new Map(sorted.map((node) => [node.id, node]));
  for (const node of sorted) {
    for (const note of node.notes) {
      notes.add(note);
    }
    if (node.ownedPaths.length === 0) {
      notes.add(`owned-paths-missing:${node.id}`);
    }
    for (const required of node.requires) {
      if (known.has(required)) {
        addEdge(required, node.id);
      }
    }
    for (const enabled of node.enables) {
      const target = byId.get(enabled);
      if (target === undefined) {
        continue;
      }
      addEdge(node.id, enabled);
      if (!target.requires.includes(node.id)) {
        notes.add(`enables-without-requires:${node.id}->${enabled}`);
      }
    }
  }

  const cycle = findCycle(ids, prerequisites);
  if (cycle !== undefined) {
    throw new RefusalError(
      `bolt dependencies contain a cycle: ${cycle.join(" -> ")}`,
    );
  }

  const level = new Map<string, number>();
  const levelOf = (id: string): number => {
    const cached = level.get(id);
    if (cached !== undefined) {
      return cached;
    }
    let result = 0;
    for (const before of prerequisites.get(id) ?? []) {
      result = Math.max(result, levelOf(before) + 1);
    }
    level.set(id, result);
    return result;
  };
  const waves: string[][] = [];
  for (const id of ids) {
    const index = levelOf(id);
    while (waves.length <= index) {
      waves.push([]);
    }
    waves[index]?.push(id);
  }

  const overlaps: PlanOverlap[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    for (let j = i + 1; j < sorted.length; j += 1) {
      const first = sorted[i] as BoltNode;
      const second = sorted[j] as BoltNode;
      const found = boltsOverlap(first, second);
      if (found !== undefined) {
        overlaps.push({
          bolts: [first.id, second.id],
          patterns: [found.a, found.b],
        });
      }
    }
  }

  const bolts: PlanBolt[] = sorted.map((node) => ({
    id: node.id,
    type: node.type,
    status: node.status,
    requires: node.requires,
    enables: node.enables,
    integrated: integrated.has(node.id),
  }));
  const edges = [...edgeKeys.values()].sort(
    (a, b) => compare(a.from, b.from) || compare(a.to, b.to),
  );
  return {
    bolts,
    edges,
    waves,
    overlaps,
    notes: [...notes].sort(compare),
  };
}
