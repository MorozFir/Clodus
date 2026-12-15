// EN: Command `aidlc-models resolve`: one stage to an assignment, as JSON or as a table.
// RU: Команда `aidlc-models resolve`: одна стадия в назначение, в виде JSON или таблицы.
import type { CommandSpec } from "../../shared/cli.js";
import { readFrozenAssignment } from "../resolve/freeze.js";
import { resolveRouted, type RoutedResult } from "../resolve/free-routing.js";
import { resolveStage, serializeAssignment } from "../resolve/resolve.js";
import type { Assignment, ResolveContext } from "../resolve/types.js";
import { contextFor, loadBolt, loadLayers, type Layers } from "./context.js";
import { ModelsInputError } from "./errors.js";

const MAX_MATCHES = 5;
const MAX_DISTANCE = 3;

// EN: Levenshtein distance of two strings.
// RU: Расстояние Левенштейна между двумя строками.
function distance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let row = 1; row <= a.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= b.length; column += 1) {
      const cost = a[row - 1] === b[column - 1] ? 0 : 1;
      current.push(
        Math.min(
          (previous[column] ?? 0) + 1,
          (current[column - 1] ?? 0) + 1,
          (previous[column - 1] ?? 0) + cost,
        ),
      );
    }
    previous = current;
  }
  return previous[b.length] ?? 0;
}

/**
 * EN: Catalogue keys close to `key`: distance up to 3 or the same first segment; nearest first, at most five.
 * RU: Ключи каталога, близкие к `key`: расстояние до 3 или тот же первый сегмент; ближайшие первыми, не более пяти.
 */
export function closeMatches(key: string, keys: Iterable<string>): string[] {
  const head = key.split(".")[0];
  return [...keys]
    .map((candidate) => ({ candidate, score: distance(key, candidate) }))
    .filter(
      ({ candidate, score }) =>
        score <= MAX_DISTANCE || candidate.split(".")[0] === head,
    )
    .sort(
      (a, b) =>
        a.score - b.score ||
        (a.candidate < b.candidate ? -1 : a.candidate > b.candidate ? 1 : 0),
    )
    .slice(0, MAX_MATCHES)
    .map(({ candidate }) => candidate);
}

/**
 * EN: Fails with a `ModelsInputError` (exit 5) when the stage is not a catalogue key.
 * RU: Бросает `ModelsInputError` (код 5), если стадии нет среди ключей каталога.
 */
export function checkStageKey(layers: Layers, stage: string): void {
  if (Object.hasOwn(layers.catalogue.stages, stage)) {
    return;
  }
  const matches = closeMatches(stage, Object.keys(layers.catalogue.stages));
  throw new ModelsInputError(
    `unknown stage key ${JSON.stringify(stage)}; ${
      matches.length === 0
        ? "no close matches"
        : `close matches: ${matches.join(", ")}`
    }`,
  );
}

// EN: Two-column table of an assignment: field, value with the deciding layer.
// RU: Двухколоночная таблица назначения: поле, значение с определяющим слоем.
function assignmentTable(result: RoutedResult): string {
  const { assignment, routing } = result;
  const { provenance } = assignment;
  const rows: [string, string][] = [
    ["stage", assignment.stage],
    ["client", assignment.client],
    ["tier", `${assignment.tier} (${provenance.tier})`],
    ["model", `${assignment.model} (${provenance.model})`],
    ["effort", `${assignment.effort} (${provenance.effort})`],
    ["client effort", assignment.client_effort ?? "-"],
    [
      "complexity",
      `${assignment.complexity.level} (${assignment.complexity.source})`,
    ],
    ["source", assignment.source],
    [
      "routing",
      `${routing.reason}${routing.blocked_until === null ? "" : ` (until ${routing.blocked_until})`}`,
    ],
    ...assignment.notes.map((note): [string, string] => ["note", note]),
  ];
  const width = Math.max(...rows.map(([field]) => field.length));
  return `${rows.map(([field, value]) => `${field.padEnd(width)}  ${value}`).join("\n")}\n`;
}

// EN: Resolution of one stage of the root of `cwd` with the routing verdict, for the bolt when given.
// RU: Разрешение одной стадии корня `cwd` с решением маршрутизации, для болта, если он задан.
export async function routeForCommand(options: {
  readonly cwd: string;
  readonly stage: string;
  readonly bolt: string | undefined;
  readonly client: string | undefined;
}): Promise<RoutedResult> {
  const layers = loadLayers(options.cwd);
  checkStageKey(layers, options.stage);
  const base = contextFor(layers, options.client);
  const route = { root: layers.root };
  if (options.bolt === undefined) {
    return resolveRouted(base, options.stage, route);
  }
  const bolt = await loadBolt(layers, base, options.bolt);
  const context: ResolveContext = {
    ...base,
    bolt: { ...bolt.models, type: bolt.type },
    frozen: readFrozenAssignment(bolt.dir, bolt.id),
  };
  return resolveRouted(context, options.stage, route);
}

/**
 * EN: Ordinary resolution (no free routing) of one stage of the root of `cwd`, for the bolt when given.
 * RU: Обычное разрешение (без бесплатной маршрутизации) одной стадии корня `cwd`, для болта, если он задан.
 */
export async function resolveForCommand(options: {
  readonly cwd: string;
  readonly stage: string;
  readonly bolt: string | undefined;
  readonly client: string | undefined;
}): Promise<Assignment> {
  const layers = loadLayers(options.cwd);
  checkStageKey(layers, options.stage);
  const base = contextFor(layers, options.client);
  if (options.bolt === undefined) {
    return resolveStage(base, options.stage);
  }
  const bolt = await loadBolt(layers, base, options.bolt);
  const context: ResolveContext = {
    ...base,
    bolt: bolt.models,
    frozen: readFrozenAssignment(bolt.dir, bolt.id),
  };
  return resolveStage(context, options.stage);
}

/**
 * EN: The `resolve` command; with `raw` the JSON is the assignment itself, without the shared result envelope.
 * RU: Команда `resolve`; при `raw` JSON - это само назначение, без общей оболочки результата.
 */
export function resolveCommand(raw: boolean): CommandSpec {
  return {
    name: "resolve",
    summary:
      "Resolve the tier, model and effort of one stage. A bolt without models.pin may carry the legacy `executor: <model>` field, read as a pin of that model when the client knows it.",
    options: {
      stage: {
        type: "string",
        required: true,
        valueName: "key",
        description: "Stage key of the catalogue",
      },
      bolt: {
        type: "string",
        valueName: "id",
        description: "Bolt id: its complexity, pin and frozen assignment apply",
      },
      client: {
        type: "string",
        valueName: "id",
        description: "Client of the catalogue (default: the configured one)",
      },
    },
    run: async (context) => {
      const result = await routeForCommand({
        cwd: context.cwd,
        stage: context.requireString("stage"),
        bolt: context.getString("bolt"),
        client: context.getString("client"),
      });
      return {
        text: raw
          ? serializeAssignment({
              ...result.assignment,
              routing: result.routing,
            })
          : assignmentTable(result),
      };
    },
  };
}
