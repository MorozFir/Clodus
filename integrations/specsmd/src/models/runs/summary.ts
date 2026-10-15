// EN: Model usage summary table of `bolt.md` between fixed markers (decisions D8, D9).
// RU: Сводная таблица использования моделей в `bolt.md` между фиксированными маркерами (решения D8, D9).
import { writeAtomic } from "../../shared/fs-atomic.js";
import { readBoltDocument } from "../cli/context.js";
import type { ProjectRules } from "../config/types.js";
import { priceOf } from "../report/report.js";
import type { RunRecord } from "./types.js";
import { totalInputTokens } from "./usage.js";

export const SUMMARY_START = "<!-- aidlc-models:summary:start -->";
export const SUMMARY_END = "<!-- aidlc-models:summary:end -->";

const SECTION_TITLE = "### Model Usage";
const HEADER =
  "| Stage | Executor | Tier | Model | Effort | Runs | Tokens | Cost |";
const SEPARATOR = "| --- | --- | --- | --- | --- | --- | --- | --- |";
const NO_DELEGATIONS = "| no delegations | | | | | 0 | 0 | 0.0000 |";

// EN: Cells of a row: stage, executor, tier, model, effort.
// RU: Ячейки строки: стадия, исполнитель, уровень, модель, усилие.
type RowKey = readonly [string, string, string, string, string];

const cell = (text: string): string =>
  text.replaceAll("|", "\\|").replace(/[\r\n]/g, " ");

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function keyOf(record: RunRecord): RowKey {
  return [
    record.stage,
    record.executor,
    record.tier ?? "-",
    record.observed_model ?? record.model ?? "-",
    record.effort ?? "-",
  ];
}

function rowOf(
  key: RowKey,
  group: readonly RunRecord[],
  prices: ProjectRules["prices"],
): string {
  const known = group.filter(
    (record) =>
      record.usage.input_tokens !== null && record.usage.output_tokens !== null,
  );
  const tokens = known.reduce(
    (sum, record) =>
      sum + totalInputTokens(record.usage) + (record.usage.output_tokens ?? 0),
    0,
  );
  const costs = group.map((record) => priceOf(record, prices));
  const cost = costs.some((value) => value === null)
    ? "unknown"
    : costs.reduce<number>((sum, value) => sum + (value ?? 0), 0).toFixed(4);
  return `| ${[
    ...key.map(cell),
    String(group.length),
    known.length === 0 ? "unknown" : String(tokens),
    cost,
  ].join(" | ")} |`;
}

/**
 * EN: The table (header, separator, rows; no trailing newline) of the records with prices of `prices`.
 * RU: Таблица (заголовок, разделитель, строки; без завершающего перевода строки) записей с ценами `prices`.
 */
export function renderModelSummary(
  records: readonly RunRecord[],
  prices: ProjectRules["prices"],
): string {
  const groups = new Map<string, { key: RowKey; group: RunRecord[] }>();
  for (const record of records) {
    const key = keyOf(record);
    const id = JSON.stringify(key);
    const entry = groups.get(id) ?? { key, group: [] };
    entry.group.push(record);
    groups.set(id, entry);
  }
  const rows = [...groups.values()]
    .sort((a, b) => {
      const index = a.key.findIndex((part, i) => part !== b.key[i]);
      return index === -1 ? 0 : compare(a.key[index] ?? "", b.key[index] ?? "");
    })
    .map(({ key, group }) => rowOf(key, group, prices));
  return [
    HEADER,
    SEPARATOR,
    ...(rows.length === 0 ? [NO_DELEGATIONS] : rows),
  ].join("\n");
}

const isMarker = (line: string): boolean =>
  line === SUMMARY_START || line === SUMMARY_END;

/**
 * EN: Replaces the content between the markers of the body by the table, else appends the section `### Model Usage`.
 * EN: Unpaired or repeated markers are removed with the stale headings they own; one section is written at the first
 * EN: start marker, or at the end when there is none.
 * RU: Заменяет содержимое между маркерами тела таблицей, иначе дописывает раздел `### Model Usage`.
 * RU: Непарные или повторные маркеры удаляются вместе с принадлежащими им устаревшими заголовками; один раздел пишется
 * RU: на месте первого начального маркера, а без него - в конце.
 */
export function applyModelSummary(body: string, table: string): string {
  const start = body.indexOf(SUMMARY_START);
  const end = body.indexOf(SUMMARY_END);
  const once =
    start !== -1 &&
    start === body.lastIndexOf(SUMMARY_START) &&
    end === body.lastIndexOf(SUMMARY_END) &&
    start + SUMMARY_START.length <= end;
  if (once) {
    return `${body.slice(0, start + SUMMARY_START.length)}\n${table}\n${body.slice(end)}`;
  }
  const section = `${SECTION_TITLE}\n\n${SUMMARY_START}\n${table}\n${SUMMARY_END}`;
  const lines = body.split("\n");
  const out: string[] = [];
  let placed = false;
  let gap = false;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    if (!isMarker(line)) {
      if (gap && line !== "") {
        out.push("");
      }
      gap = false;
      out.push(line);
      continue;
    }
    // EN: The heading that precedes a marker belongs to it.
    // RU: Заголовок перед маркером принадлежит ему.
    let back = out.length;
    while (back > 0 && out[back - 1] === "") {
      back -= 1;
    }
    if (back > 0 && out[back - 1] === SECTION_TITLE) {
      out.length = back - 1;
    }
    if (line === SUMMARY_START) {
      let next = index + 1;
      while (next < lines.length && !isMarker(lines[next] ?? "")) {
        next += 1;
      }
      if (next < lines.length && lines[next] === SUMMARY_END) {
        index = next;
      } else {
        while ((lines[index + 1] ?? "").startsWith("|")) {
          index += 1;
        }
      }
      if (!placed) {
        placed = true;
        if (out.length > 0 && out.at(-1) !== "") {
          out.push("");
        }
        out.push(section);
        gap = true;
      }
    }
  }
  const rest = out.join("\n");
  if (placed) {
    return rest;
  }
  const separator = rest === "" ? "" : rest.endsWith("\n") ? "\n" : "\n\n";
  return `${rest}${separator}${section}\n`;
}

/**
 * EN: Writes the summary into the body of the bolt file atomically; the frontmatter stays byte-identical.
 * RU: Атомарно записывает сводку в тело файла болта; frontmatter остается побайтно прежним.
 */
export async function writeBoltSummary(
  boltFile: string,
  records: readonly RunRecord[],
  prices: ProjectRules["prices"],
): Promise<void> {
  const document = await readBoltDocument(boltFile);
  const bytes = document.toBytes();
  const head = bytes.subarray(0, bytes.length - document.body.length);
  const body = applyModelSummary(
    document.body.toString("utf8"),
    renderModelSummary(records, prices),
  );
  await writeAtomic(boltFile, Buffer.concat([head, Buffer.from(body, "utf8")]));
}
