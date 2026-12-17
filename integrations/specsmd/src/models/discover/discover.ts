// EN: Orchestration of `aidlc-models discover`: candidates, optional probe, project or personal write.
// RU: Оркестрация `aidlc-models discover`: кандидаты, необязательная проверка, запись проекта или персональных настроек.
import { join, resolve } from "node:path";
import { catalogueStageKeys } from "../catalog/catalogue.js";
import {
  loadLayers,
  PERSONAL_FILE,
  PROJECT_FILE,
  relativeTo,
  type Layers,
} from "../cli/context.js";
import { ModelsInputError } from "../cli/errors.js";
import { FORBIDDEN_KEYS, MODEL_ID_PATTERN } from "../config/check.js";
import { FREE_TIER, TIERS, type ClientTier } from "../config/scales.js";
import type { ClientDescriptor } from "../config/types.js";
import {
  listCandidates,
  mergeCandidates,
  parseCandidateFile,
} from "./candidates.js";
import { MODEL_PLACEHOLDER, probeModels, probeValue } from "./probe.js";
import type { Candidate, CandidateSet, ProbeResult } from "./types.js";
import {
  buildClientProfile,
  writePersonalAvailability,
  writeProjectDiscovery,
} from "./write.js";

export const DISCOVER_EXIT = { OK: 0, PROBE_FAILED: 4, CONFIG: 5 } as const;

export interface DiscoveryOutcome {
  readonly exitCode: number;
  readonly client: string;
  readonly mode: "project" | "personal";
  readonly file: string;
  readonly candidates: {
    id: string;
    tiers: string[];
    source: string;
    probe: string;
  }[];
  readonly failed: string[];
  readonly notes: string[];
}

interface DiscoveryOptions {
  cwd: string;
  client: string;
  candidatesFile?: string;
  probe: boolean;
  personal: boolean;
  available?: readonly string[];
  now?: () => Date;
}

const NO_CANDIDATES_HINT =
  "the client has no list command and no candidate file was given; run the model-setup skill";

// EN: Checks the combination of options and the ids of `--available` before anything is read or run.
// RU: Проверяет сочетание опций и идентификаторы `--available` до любого чтения и запуска.
function checkOptions(options: DiscoveryOptions): void {
  const { available, personal, probe } = options;
  if (available !== undefined && !personal) {
    throw new ModelsInputError("--available needs --personal");
  }
  if (personal && !probe && available === undefined) {
    throw new ModelsInputError(
      "personal availability needs --probe or an explicit --available list",
    );
  }
  if (personal && probe && available !== undefined) {
    throw new ModelsInputError(
      "--probe and --available cannot be used together",
    );
  }
  if (available?.length === 0) {
    throw new ModelsInputError("--available lists no model ids");
  }
  for (const id of available ?? []) {
    if (!MODEL_ID_PATTERN.test(id)) {
      throw new ModelsInputError(
        `--available: model id ${JSON.stringify(id)} does not match ${MODEL_ID_PATTERN.source}`,
      );
    }
    if (FORBIDDEN_KEYS.has(id)) {
      throw new ModelsInputError(
        `--available: model id ${JSON.stringify(id)} is a reserved key`,
      );
    }
  }
}

// EN: Rejects candidate ids that the configuration layer forbids as keys, before any probe or write.
// RU: Отвергает идентификаторы кандидатов, запрещенные слоем конфигурации как ключи, до любой проверки и записи.
function checkCandidateIds(set: CandidateSet): void {
  for (const item of set.candidates) {
    if (FORBIDDEN_KEYS.has(item.id)) {
      throw new ModelsInputError(
        `candidate model id ${JSON.stringify(item.id)} is a reserved key`,
      );
    }
  }
}

// EN: Candidates of the client from its project profile, used by personal mode when no source is given.
// RU: Кандидаты клиента из его профиля проекта; используются персональным режимом, когда источника нет.
function profileCandidates(layers: Layers, client: string): CandidateSet {
  const profile = Object.hasOwn(layers.project.clients, client)
    ? layers.project.clients[client]
    : undefined;
  const found = new Map<string, Candidate>();
  const clientTiers: readonly ClientTier[] = [...TIERS, FREE_TIER];
  for (const tier of clientTiers) {
    for (const id of profile?.tiers[tier]?.models ?? []) {
      const previous = found.get(id);
      const provenance = profile?.models?.[id];
      found.set(id, {
        id,
        tiers: [...(previous?.tiers ?? []), tier],
        effort: [...(provenance?.effort ?? [])],
        source:
          provenance?.source === "list" || provenance?.source === "docs"
            ? provenance.source
            : "manual",
      });
    }
  }
  return { candidates: [...found.values()], notes: [] };
}

// EN: Keeps the listed ids that match `list_filter` of the descriptor and puts them into `list_tier`, in listed order.
// RU: Оставляет перечисленные идентификаторы, подходящие под `list_filter` описания, и относит их к `list_tier` в порядке списка.
function filterListed(
  listed: CandidateSet,
  descriptor: ClientDescriptor,
): CandidateSet {
  if (descriptor.list_filter === undefined) {
    return listed;
  }
  const pattern = new RegExp(descriptor.list_filter);
  const tiers =
    descriptor.list_tier === undefined ? [] : [descriptor.list_tier];
  return {
    ...listed,
    candidates: listed.candidates
      .filter((item) => pattern.test(item.id))
      .map((item) => ({ ...item, tiers: [...tiers] })),
  };
}

async function gatherCandidates(
  layers: Layers,
  descriptor: ClientDescriptor,
  options: DiscoveryOptions,
): Promise<CandidateSet> {
  const file =
    options.candidatesFile === undefined
      ? null
      : parseCandidateFile(
          resolve(options.cwd, options.candidatesFile),
          options.client,
        );
  const listed =
    descriptor.list_command === null
      ? null
      : await listCandidates(descriptor.list_command, layers.root);
  let set = mergeCandidates(
    listed === null ? null : filterListed(listed, descriptor),
    file,
  );
  if (listed === null && file === null && options.personal) {
    set = profileCandidates(layers, options.client);
  }
  if (set.candidates.length === 0) {
    throw new ModelsInputError(
      listed === null && file === null
        ? `no candidates for client ${options.client}: ${NO_CANDIDATES_HINT}`
        : `no candidates for client ${options.client}: the sources list no models`,
    );
  }
  checkCandidateIds(set);
  return set;
}

// EN: Probe command of the descriptor; it must hold the placeholder in at least one element.
// RU: Команда проверки из описания клиента; шаблон должен быть хотя бы в одном элементе.
function probeCommand(
  descriptor: ClientDescriptor,
  client: string,
): readonly string[] {
  const command = descriptor.probe_command;
  if (
    command === undefined ||
    !command.some((element) => element.includes(MODEL_PLACEHOLDER))
  ) {
    throw new ModelsInputError(
      `client ${client} has no probe command with ${MODEL_PLACEHOLDER}; run without --probe`,
    );
  }
  return command;
}

const timestamp = (date: Date): string =>
  date.toISOString().replace(/\.\d{3}Z$/, "Z");

/**
 * EN: Runs discovery for a client and writes the result.
 * RU: Выполняет обнаружение моделей клиента и записывает результат.
 */
export async function runDiscovery(
  options: DiscoveryOptions,
): Promise<DiscoveryOutcome> {
  checkOptions(options);
  const layers = loadLayers(options.cwd);
  const { client } = options;
  const descriptor = Object.hasOwn(layers.catalogue.clients, client)
    ? layers.catalogue.clients[client]
    : undefined;
  if (descriptor === undefined) {
    throw new ModelsInputError(`unknown client ${JSON.stringify(client)}`);
  }
  const command = options.probe ? probeCommand(descriptor, client) : null;
  const set = await gatherCandidates(layers, descriptor, options);
  const ids = set.candidates.map((item) => item.id);
  const results =
    command === null
      ? []
      : await probeModels(command, ids, {
          cwd: layers.root,
          ...(descriptor.probe_format === undefined
            ? {}
            : { format: descriptor.probe_format }),
        });
  const probes: ReadonlyMap<string, ProbeResult> | null =
    command === null ? null : new Map(results.map((item) => [item.id, item]));
  const writeOptions = { knownStages: catalogueStageKeys(layers.catalogue) };
  const notes = [...set.notes];
  let target: string;
  if (options.personal) {
    target = PERSONAL_FILE;
    const listedAvailable = options.available;
    if (listedAvailable !== undefined) {
      for (const id of listedAvailable.filter((item) => !ids.includes(item))) {
        notes.push(`not a candidate: ${id}`);
      }
    }
    const available = ids.filter((id) =>
      probes === null
        ? (listedAvailable ?? []).includes(id)
        : probes.get(id)?.status === "ok",
    );
    await writePersonalAvailability(
      join(layers.root, PERSONAL_FILE),
      {
        candidates: ids,
        available,
        unavailable: ids.filter((id) => !available.includes(id)),
      },
      writeOptions,
    );
  } else {
    target = PROJECT_FILE;
    const stamp = timestamp(options.now?.() ?? new Date());
    await writeProjectDiscovery(
      join(layers.root, PROJECT_FILE),
      client,
      buildClientProfile(set, probes, stamp),
      writeOptions,
    );
  }
  const failed = results
    .filter((item) => item.status === "failed")
    .map((item) => item.id);
  return {
    exitCode: failed.length > 0 ? DISCOVER_EXIT.PROBE_FAILED : DISCOVER_EXIT.OK,
    client,
    mode: options.personal ? "personal" : "project",
    file: relativeTo(layers.root, join(layers.root, target)),
    candidates: set.candidates.map((item) => {
      const probe = probes?.get(item.id);
      return {
        id: item.id,
        tiers: [...item.tiers],
        source: item.source,
        probe: probe === undefined ? "skipped" : probeValue(probe),
      };
    }),
    failed,
    notes,
  };
}
