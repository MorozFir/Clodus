// EN: Token usage of a finished subagent read from its transcript (JSONL, tolerant to unknown lines).
// RU: Расход токенов завершенного субагента по его транскрипту (JSONL, терпимый к неизвестным строкам).
import { readFile, stat } from "node:fs/promises";
import { MODEL_ID_PATTERN } from "../config/check.js";
import type { CachedUsage } from "./types.js";

const SYNTHETIC_MODEL = "<synthetic>";

// EN: Messages already counted by earlier records of the same transcript: ids, and positions of lines without an id.
// RU: Сообщения, уже учтенные прежними записями того же транскрипта: идентификаторы и позиции строк без идентификатора.
export interface CountedMessages {
  readonly ids: readonly string[];
  readonly positions: readonly number[];
}

// EN: Summed usage, the distinct models of the usage lines in order of first appearance (`<synthetic>` excluded),
// EN: the model of the last usage line and the messages counted by this read.
// RU: Суммарный расход, различные модели строк с расходом в порядке первого появления (без `<synthetic>`),
// RU: модель последней строки с расходом и сообщения, учтенные этим чтением.
export interface TranscriptUsage {
  readonly usage: CachedUsage;
  readonly models: string[];
  readonly lastModel: string | null;
  readonly counted: CountedMessages;
  readonly skipped: number;
}

interface Counts {
  readonly input: number;
  readonly output: number;
  readonly creation: number | null;
  readonly read: number | null;
  readonly five: number | null;
  readonly hour: number | null;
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

const sum = (
  items: readonly Counts[],
  pick: (item: Counts) => number | null,
): number | null =>
  items.some((item) => pick(item) !== null)
    ? items.reduce((total, item) => total + (pick(item) ?? 0), 0)
    : null;

/**
 * EN: Sums `message.usage` of the assistant lines of a transcript, deduplicated by `message.id` (the last line wins).
 * EN: Messages named in `already` are left out and only counted in `skipped`. A cache member is summed when at least
 * EN: one counted line carries it. A missing, unreadable or usage-free transcript gives null usage.
 * RU: Суммирует `message.usage` строк ассистента транскрипта с дедупликацией по `message.id` (побеждает последняя строка).
 * RU: Сообщения из `already` пропускаются и только учитываются в `skipped`. Кэш-член суммируется, если его несет хотя бы
 * RU: одна учтенная строка. Отсутствующий, нечитаемый или без расхода транскрипт дает расход `null`.
 */
export async function readTranscriptUsage(
  path: string | undefined,
  already?: CountedMessages,
): Promise<TranscriptUsage> {
  const text = await readText(path);
  const knownIds = new Set(already?.ids ?? []);
  const knownPositions = new Set(already?.positions ?? []);
  const byId = new Map<string, Counts>();
  const anonymous = new Map<number, Counts>();
  const models: string[] = [];
  let lastModel: string | null = null;
  let skipped = 0;
  const lines = (text ?? "").split("\n");
  for (const [position, line] of lines.entries()) {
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
    const named = typeof id === "string" && id !== "";
    if (named ? knownIds.has(id) : knownPositions.has(position)) {
      skipped += 1;
      continue;
    }
    const creation = usage["cache_creation_input_tokens"];
    const read = usage["cache_read_input_tokens"];
    const ttl = usage["cache_creation"];
    const five = isRecord(ttl) ? ttl["ephemeral_5m_input_tokens"] : undefined;
    const hour = isRecord(ttl) ? ttl["ephemeral_1h_input_tokens"] : undefined;
    const knownSplit = (isCount(five) ? five : 0) + (isCount(hour) ? hour : 0);
    const validSplit =
      (!isRecord(ttl) ||
        Object.keys(ttl).every((key) =>
          ["ephemeral_5m_input_tokens", "ephemeral_1h_input_tokens"].includes(
            key,
          ),
        )) &&
      (five == null || isCount(five)) &&
      (hour == null || isCount(hour)) &&
      (!isCount(creation) || knownSplit <= creation);
    const counts: Counts = {
      five: validSplit && isCount(five) ? five : null,
      hour: validSplit && isCount(hour) ? hour : null,
      input,
      output,
      creation: isCount(creation)
        ? creation
        : validSplit && (isCount(five) || isCount(hour))
          ? knownSplit
          : null,
      read: isCount(read) ? read : null,
    };
    if (named) {
      byId.set(id, counts);
    } else {
      anonymous.set(position, counts);
    }
    const model = message["model"];
    if (
      typeof model === "string" &&
      model !== SYNTHETIC_MODEL &&
      MODEL_ID_PATTERN.test(model)
    ) {
      lastModel = model;
      if (!models.includes(model)) {
        models.push(model);
      }
    }
  }
  const all = [...byId.values(), ...anonymous.values()];
  const counted: CountedMessages = {
    ids: [...byId.keys()],
    positions: [...anonymous.keys()],
  };
  if (all.length === 0) {
    return {
      usage: { input_tokens: null, output_tokens: null },
      models,
      lastModel,
      counted,
      skipped,
    };
  }
  const creation = sum(all, (item) => item.creation);
  const read = sum(all, (item) => item.read);
  const five = sum(all, (item) => item.five);
  const hour = sum(all, (item) => item.hour);
  return {
    usage: {
      input_tokens: all.reduce((total, item) => total + item.input, 0),
      output_tokens: all.reduce((total, item) => total + item.output, 0),
      ...(creation === null ? {} : { cache_creation_input_tokens: creation }),
      ...(five === null && hour === null
        ? {}
        : {
            cache_creation: {
              ...(five === null ? {} : { ephemeral_5m_input_tokens: five }),
              ...(hour === null ? {} : { ephemeral_1h_input_tokens: hour }),
            },
          }),
      ...(read === null ? {} : { cache_read_input_tokens: read }),
    },
    models,
    lastModel,
    counted,
    skipped,
  };
}
