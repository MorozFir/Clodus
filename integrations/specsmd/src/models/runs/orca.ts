// EN: Usage of an Orca worker read through `<orca binary> orchestration worker-show` (decision D6); the binary comes
// EN: from the single resolver.
// RU: Расход рабочего Orca, прочитанный через `<программа orca> orchestration worker-show` (решение D6); программа
// RU: берется из единственного разрешения.
import { exec } from "../../shared/exec.js";
import { resolveOrcaBinary } from "../../run/orca-binary.js";
import { MODEL_ID_PATTERN } from "../config/check.js";
import type { CachedUsage, RunUsage } from "./types.js";

const TIMEOUT_MS = 20_000;

// EN: Usage found in the answer; `note` explains why none was found.
// RU: Расход, найденный в ответе; `note` объясняет, почему расхода нет.
export interface OrcaUsage {
  readonly usage: CachedUsage;
  readonly model: string | null;
  readonly note: string | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const figure = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;

const NONE: RunUsage = { input_tokens: null, output_tokens: null };

const failed = (reason: string): OrcaUsage => ({
  usage: NONE,
  model: null,
  note: `usage: orca worker-show ${reason}`,
});

// EN: The first of the documented locations that holds at least one token figure.
// RU: Первое из документированных мест, где есть хотя бы одна величина токенов.
function findUsage(answer: unknown): OrcaUsage | null {
  const result = isRecord(answer) ? answer["result"] : undefined;
  if (!isRecord(result)) {
    return null;
  }
  const worker = result["worker"];
  const dispatch = result["dispatch"];
  const places = [
    isRecord(worker) ? worker["usage"] : undefined,
    result["usage"],
    isRecord(dispatch) ? dispatch["usage"] : undefined,
  ];
  for (const place of places) {
    if (!isRecord(place)) {
      continue;
    }
    const creation = figure(
      place["cache_creation_input_tokens"] ?? place["cacheCreationInputTokens"],
    );
    const read = figure(
      place["cache_read_input_tokens"] ?? place["cacheReadInputTokens"],
    );
    const usage: CachedUsage = {
      input_tokens: figure(place["input_tokens"] ?? place["inputTokens"]),
      output_tokens: figure(place["output_tokens"] ?? place["outputTokens"]),
      ...(creation === null ? {} : { cache_creation_input_tokens: creation }),
      ...(read === null ? {} : { cache_read_input_tokens: read }),
    };
    if (usage.input_tokens !== null || usage.output_tokens !== null) {
      const model = place["model"];
      return {
        usage,
        model:
          typeof model === "string" && MODEL_ID_PATTERN.test(model)
            ? model
            : null,
        note: null,
      };
    }
  }
  return null;
}

/**
 * EN: Usage of a dispatch; any failure gives null usage and a note, never an error.
 * RU: Расход рассылки; любой сбой дает расход `null` и примечание, но не ошибку.
 */
export async function readOrcaUsage(
  dispatch: string,
  options: {
    readonly cwd: string;
    readonly env: Readonly<Record<string, string | undefined>>;
    readonly platform?: NodeJS.Platform;
  },
): Promise<OrcaUsage> {
  let stdout: string;
  try {
    const result = await exec(
      [
        resolveOrcaBinary(options.env, options.platform ?? process.platform),
        "orchestration",
        "worker-show",
        "--dispatch",
        dispatch,
        "--json",
      ],
      { cwd: options.cwd, env: options.env, timeoutMs: TIMEOUT_MS },
    );
    if (result.status !== 0) {
      return failed(`failed (exit ${String(result.status)})`);
    }
    stdout = result.stdout;
  } catch (error) {
    return failed(
      `cannot run: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  let answer: unknown;
  try {
    answer = JSON.parse(stdout);
  } catch {
    return failed("returned unparseable output");
  }
  return findUsage(answer) ?? failed("returned no usage");
}
