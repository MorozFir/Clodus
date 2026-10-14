// EN: Token usage of a finished subagent read from its transcript (JSONL, tolerant to unknown lines).
// RU: Расход токенов завершенного субагента по его транскрипту (JSONL, терпимый к неизвестным строкам).
import { readFile, stat } from "node:fs/promises";
import { MODEL_ID_PATTERN } from "../config/check.js";
import type { RunUsage } from "./types.js";

const SYNTHETIC_MODEL = "<synthetic>";

// EN: Summed usage and the distinct models of the usage lines in order of first appearance (`<synthetic>` excluded).
// RU: Суммарный расход и различные модели строк с расходом в порядке первого появления (без `<synthetic>`).
export interface TranscriptUsage {
  readonly usage: RunUsage;
  readonly models: string[];
}

interface Counts {
  readonly input: number;
  readonly output: number;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

// EN: Text of the transcript, or `null` for a missing path, a missing file and anything but a regular file.
// RU: Текст транскрипта либо `null` для отсутствующего пути, файла и всего, кроме обычного файла.
async function readText(path: string | undefined): Promise<string | null> {
  if (path === undefined) {
    return null;
  }
  try {
    if (!(await stat(path)).isFile()) {
      return null;
    }
    return await readFile(path, "utf8");
  } catch {
    return null;
  }
}

/**
 * EN: Sums `message.usage` of the assistant lines of a transcript, deduplicated by `message.id` (the last line wins).
 * EN: A missing, unreadable or usage-free transcript gives null usage.
 * RU: Суммирует `message.usage` строк ассистента транскрипта с дедупликацией по `message.id` (побеждает последняя строка).
 * RU: Отсутствующий, нечитаемый или без расхода транскрипт дает расход `null`.
 */
export async function readTranscriptUsage(
  path: string | undefined,
): Promise<TranscriptUsage> {
  const text = await readText(path);
  const byId = new Map<string, Counts>();
  const anonymous: Counts[] = [];
  const models: string[] = [];
  for (const line of (text ?? "").split("\n")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    if (!isRecord(parsed) || parsed["type"] !== "assistant") {
      continue;
    }
    const message = parsed["message"];
    const usage = isRecord(message) ? message["usage"] : undefined;
    if (!isRecord(message) || !isRecord(usage)) {
      continue;
    }
    const input = usage["input_tokens"];
    const output = usage["output_tokens"];
    if (!isCount(input) || !isCount(output)) {
      continue;
    }
    const id = message["id"];
    if (typeof id === "string" && id !== "") {
      byId.set(id, { input, output });
    } else {
      anonymous.push({ input, output });
    }
    const model = message["model"];
    if (
      typeof model === "string" &&
      model !== SYNTHETIC_MODEL &&
      MODEL_ID_PATTERN.test(model) &&
      !models.includes(model)
    ) {
      models.push(model);
    }
  }
  const all = [...byId.values(), ...anonymous];
  if (all.length === 0) {
    return { usage: { input_tokens: null, output_tokens: null }, models };
  }
  return {
    usage: {
      input_tokens: all.reduce((sum, item) => sum + item.input, 0),
      output_tokens: all.reduce((sum, item) => sum + item.output, 0),
    },
    models,
  };
}
