import { UsageError } from "../shared/errors.js";
import { PatchApplyError, PatchFormatError } from "./sync-errors.js";

// EN: Unified diff generation (Myers), parsing and strict application (design 3.4).
// EN: Documents are arrays of line keys; a trailing NUL on the last key marks a missing final newline.
// RU: Генерация унифицированных diff (алгоритм Майерса), разбор и строгое применение (дизайн 3.4).
// RU: Документы - массивы ключей строк; завершающий NUL у последнего ключа означает отсутствие финального перевода строки.

export type LineOp = " " | "+" | "-";

export interface PatchLine {
  readonly op: LineOp;
  /** EN: Line text; a trailing NUL marks a line without a final newline. RU: Текст строки; завершающий NUL помечает строку без завершающего перевода строки. */
  readonly key: string;
}

export interface Hunk {
  readonly oldStart: number;
  readonly oldCount: number;
  readonly newStart: number;
  readonly newCount: number;
  readonly lines: readonly PatchLine[];
}

export interface FilePatch {
  readonly path: string;
  readonly hunks: readonly Hunk[];
}

export const DEFAULT_CONTEXT = 3;
const NO_EOL = "\0";
const NO_EOL_MARKER = "\\ No newline at end of file";

const strictDecoder = new TextDecoder("utf-8", { fatal: true });

function decode(content: Uint8Array): string | undefined {
  if (content.includes(0)) {
    return undefined;
  }
  try {
    return strictDecoder.decode(content);
  } catch {
    return undefined;
  }
}

function toKeys(text: string): string[] {
  if (text === "") {
    return [];
  }
  const parts = text.split("\n");
  if (parts[parts.length - 1] === "") {
    parts.pop();
    return parts;
  }
  const last = parts.pop() ?? "";
  parts.push(last + NO_EOL);
  return parts;
}

function fromKeys(keys: readonly string[]): string {
  let text = "";
  keys.forEach((key, index) => {
    if (key.endsWith(NO_EOL) && index === keys.length - 1) {
      text += key.slice(0, -1);
    } else {
      text += `${key}\n`;
    }
  });
  return text;
}

type Edit = { readonly op: LineOp; readonly key: string };

// EN: Myers O(ND) shortest edit script on the part between the common prefix and suffix.
// RU: Кратчайший скрипт правок по Майерсу O(ND) для части между общим префиксом и суффиксом.
function diffKeys(a: readonly string[], b: readonly string[]): Edit[] {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    start += 1;
  }
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA -= 1;
    endB -= 1;
  }
  const middle = myers(a.slice(start, endA), b.slice(start, endB));
  return [
    ...a.slice(0, start).map((key): Edit => ({ op: " ", key })),
    ...middle,
    ...a.slice(endA).map((key): Edit => ({ op: " ", key })),
  ];
}

function myers(a: readonly string[], b: readonly string[]): Edit[] {
  const n = a.length;
  const m = b.length;
  if (n === 0) {
    return b.map((key): Edit => ({ op: "+", key }));
  }
  if (m === 0) {
    return a.map((key): Edit => ({ op: "-", key }));
  }
  const max = n + m;
  const offset = max + 1;
  let v = new Int32Array(2 * max + 3);
  const trace: Int32Array[] = [];
  let found = -1;
  for (let d = 0; d <= max && found < 0; d += 1) {
    trace.push(v.slice());
    for (let k = -d; k <= d; k += 2) {
      let x =
        k === -d ||
        (k !== d && (v[offset + k - 1] ?? 0) < (v[offset + k + 1] ?? 0))
          ? (v[offset + k + 1] ?? 0)
          : (v[offset + k - 1] ?? 0) + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x += 1;
        y += 1;
      }
      v[offset + k] = x;
      if (x >= n && y >= m) {
        found = d;
        break;
      }
    }
    v = v.slice();
  }
  // EN: Backtrack through the saved frontiers. RU: Обратный проход по сохраненным фронтам.
  const edits: Edit[] = [];
  let x = n;
  let y = m;
  for (let d = found; d > 0; d -= 1) {
    const previous = trace[d] as Int32Array;
    const k = x - y;
    const down =
      k === -d ||
      (k !== d &&
        (previous[offset + k - 1] ?? 0) < (previous[offset + k + 1] ?? 0));
    const prevK = down ? k + 1 : k - 1;
    const prevX = previous[offset + prevK] ?? 0;
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY && x - 1 >= (down ? prevX : prevX + 1)) {
      x -= 1;
      y -= 1;
      edits.push({ op: " ", key: a[x] as string });
    }
    if (down) {
      y -= 1;
      edits.push({ op: "+", key: b[y] as string });
    } else {
      x -= 1;
      edits.push({ op: "-", key: a[x] as string });
    }
  }
  while (x > 0 && y > 0) {
    x -= 1;
    y -= 1;
    edits.push({ op: " ", key: a[x] as string });
  }
  return edits.reverse();
}

function buildHunks(edits: readonly Edit[], context: number): Hunk[] {
  const changed: number[] = [];
  edits.forEach((edit, index) => {
    if (edit.op !== " ") {
      changed.push(index);
    }
  });
  const hunks: Hunk[] = [];
  let i = 0;
  while (i < changed.length) {
    let first = changed[i] as number;
    let last = first;
    while (i + 1 < changed.length) {
      const next = changed[i + 1] as number;
      if (next - last - 1 <= 2 * context) {
        last = next;
        i += 1;
      } else {
        break;
      }
    }
    i += 1;
    first = Math.max(0, first - context);
    const end = Math.min(edits.length - 1, last + context);
    let oldStart = 1;
    let newStart = 1;
    for (let j = 0; j < first; j += 1) {
      if ((edits[j] as Edit).op !== "+") {
        oldStart += 1;
      }
      if ((edits[j] as Edit).op !== "-") {
        newStart += 1;
      }
    }
    const lines = edits.slice(first, end + 1);
    const oldCount = lines.filter((line) => line.op !== "+").length;
    const newCount = lines.filter((line) => line.op !== "-").length;
    hunks.push({
      oldStart: oldCount === 0 ? oldStart - 1 : oldStart,
      oldCount,
      newStart: newCount === 0 ? newStart - 1 : newStart,
      newCount,
      lines,
    });
  }
  return hunks;
}

/**
 * EN: Diff of two text files; undefined when equal. Binary or non-UTF-8 input is a usage error.
 * RU: Diff двух текстовых файлов; undefined, если они равны. Двоичные данные или не UTF-8 - ошибка использования.
 */
export function diffFile(
  path: string,
  before: Uint8Array,
  after: Uint8Array,
  context = DEFAULT_CONTEXT,
): FilePatch | undefined {
  const a = decode(before);
  const b = decode(after);
  if (a === undefined || b === undefined) {
    throw new UsageError(
      `${path}: binary or non-UTF-8 content is not supported`,
    );
  }
  if (a === b) {
    return undefined;
  }
  const hunks = buildHunks(diffKeys(toKeys(a), toKeys(b)), context);
  return { path, hunks };
}

function range(start: number, count: number): string {
  return count === 1 ? String(start) : `${String(start)},${String(count)}`;
}

/**
 * EN: Normalized patch text: `a/<path>`, `b/<path>`, LF, no `index` lines.
 * RU: Нормализованный текст патча: `a/<path>`, `b/<path>`, LF, без строк `index`.
 */
export function formatPatch(files: readonly FilePatch[]): string {
  const out: string[] = [];
  for (const file of files) {
    out.push(
      `diff --git a/${file.path} b/${file.path}`,
      `--- a/${file.path}`,
      `+++ b/${file.path}`,
    );
    for (const hunk of file.hunks) {
      out.push(
        `@@ -${range(hunk.oldStart, hunk.oldCount)} +${range(hunk.newStart, hunk.newCount)} @@`,
      );
      for (const line of hunk.lines) {
        const noEol = line.key.endsWith(NO_EOL);
        out.push(`${line.op}${noEol ? line.key.slice(0, -1) : line.key}`);
        if (noEol) {
          out.push(NO_EOL_MARKER);
        }
      }
    }
  }
  return out.length === 0 ? "" : `${out.join("\n")}\n`;
}

const HUNK_HEADER = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

function stripPrefix(raw: string, prefix: "a/" | "b/", line: number): string {
  const name = raw.split("\t")[0] ?? raw;
  if (name === "/dev/null") {
    throw new PatchFormatError(
      `line ${String(line)}: file creation and deletion are not supported`,
    );
  }
  if (!name.startsWith(prefix)) {
    throw new PatchFormatError(
      `line ${String(line)}: expected a path starting with "${prefix}"`,
    );
  }
  return name.slice(prefix.length);
}

/**
 * EN: Parses patch text into per-file hunks; throws `PatchFormatError` on malformed input.
 * RU: Разбирает текст патча в блоки по файлам; `PatchFormatError` при некорректном вводе.
 */
export function parsePatch(text: string): FilePatch[] {
  if (text === "") {
    return [];
  }
  const rows = text.split("\n");
  if (rows[rows.length - 1] === "") {
    rows.pop();
  }
  const files: FilePatch[] = [];
  let index = 0;
  while (index < rows.length) {
    const row = rows[index] as string;
    if (!row.startsWith("--- ")) {
      index += 1;
      continue;
    }
    const oldPath = stripPrefix(row.slice(4), "a/", index + 1);
    const next = rows[index + 1];
    if (next === undefined || !next.startsWith("+++ ")) {
      throw new PatchFormatError(`line ${String(index + 2)}: expected "+++"`);
    }
    const newPath = stripPrefix(next.slice(4), "b/", index + 2);
    if (oldPath !== newPath) {
      throw new PatchFormatError(
        `line ${String(index + 2)}: old and new paths differ ("${oldPath}", "${newPath}")`,
      );
    }
    index += 2;
    const hunks: Hunk[] = [];
    for (;;) {
      const header = HUNK_HEADER.exec(rows[index] ?? "");
      if (header === null) {
        break;
      }
      const oldStart = Number(header[1]);
      const oldCount = header[2] === undefined ? 1 : Number(header[2]);
      const newStart = Number(header[3]);
      const newCount = header[4] === undefined ? 1 : Number(header[4]);
      const lines: PatchLine[] = [];
      let seenOld = 0;
      let seenNew = 0;
      index += 1;
      while (seenOld < oldCount || seenNew < newCount) {
        const body = rows[index];
        const op = body?.[0];
        if (body === undefined || (op !== " " && op !== "+" && op !== "-")) {
          throw new PatchFormatError(
            `line ${String(index + 1)}: hunk is shorter than its header declares`,
          );
        }
        lines.push({ op, key: body.slice(1) });
        if (op !== "+") {
          seenOld += 1;
        }
        if (op !== "-") {
          seenNew += 1;
        }
        index += 1;
        if (rows[index] === NO_EOL_MARKER) {
          const last = lines[lines.length - 1] as PatchLine;
          lines[lines.length - 1] = { op: last.op, key: last.key + NO_EOL };
          index += 1;
        }
      }
      if (seenOld !== oldCount || seenNew !== newCount) {
        throw new PatchFormatError(
          `line ${String(index)}: hunk line counts do not match its header`,
        );
      }
      hunks.push({ oldStart, oldCount, newStart, newCount, lines });
    }
    files.push({ path: oldPath, hunks });
  }
  return files;
}

/**
 * EN: Strict application: every context and removed line must match at the stated position; no offset, no fuzz.
 * RU: Строгое применение: каждая контекстная и удаляемая строка должна совпасть в указанной позиции; без смещения и fuzz.
 */
export function applyFilePatch(content: Uint8Array, patch: FilePatch): Buffer {
  const text = decode(content);
  if (text === undefined) {
    throw new PatchApplyError(`${patch.path}: content is binary or not UTF-8`, {
      path: patch.path,
    });
  }
  const source = toKeys(text);
  const out: string[] = [];
  let position = 0;
  for (const hunk of patch.hunks) {
    const start = hunk.oldCount === 0 ? hunk.oldStart : hunk.oldStart - 1;
    if (start < position || start > source.length) {
      throw new PatchApplyError(
        `${patch.path}: hunk at line ${String(hunk.oldStart)} lies outside the file`,
        { path: patch.path },
      );
    }
    out.push(...source.slice(position, start));
    let cursor = start;
    for (const line of hunk.lines) {
      if (line.op === "+") {
        out.push(line.key);
        continue;
      }
      if (source[cursor] !== line.key) {
        throw new PatchApplyError(
          `${patch.path}: context mismatch at line ${String(cursor + 1)} (hunk @@ -${String(hunk.oldStart)})`,
          { path: patch.path },
        );
      }
      if (line.op === " ") {
        out.push(line.key);
      }
      cursor += 1;
    }
    position = cursor;
  }
  out.push(...source.slice(position));
  return Buffer.from(fromKeys(out), "utf8");
}
