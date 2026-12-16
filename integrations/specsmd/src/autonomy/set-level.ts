// EN: Changes of the autonomy level (autonomy-level-setting AC-3, AC-4, AC-6, EC-4): the intent key `autonomy:` of
// EN: `requirements.md` with an `autonomy-change` line in `events.jsonl`, and `default_level` of
// EN: `memory-bank/autonomy.yaml` with an entry of its `history`. A set to the level in effect writes nothing.
// RU: Изменения уровня автономности (autonomy-level-setting AC-3, AC-4, AC-6, EC-4): ключ намерения `autonomy:` в
// RU: `requirements.md` со строкой `autonomy-change` в `events.jsonl` и `default_level` файла `memory-bank/autonomy.yaml`
// RU: с записью в его `history`. Установка действующего уровня ничего не пишет.
import { auditLogEnabled } from "../shared/audit-log.js";
import { isDeepStrictEqual } from "node:util";
import { join } from "node:path";
import { Document, isSeq } from "yaml";
import { UsageError } from "../shared/errors.js";
import { FrontmatterDocument } from "../shared/frontmatter.js";
import { withLock, writeAtomic } from "../shared/fs-atomic.js";
import { withEventLock } from "./events.js";
import {
  intentLevelOf,
  PROJECT_FILE,
  PROJECT_SCHEMA,
  readProjectLayers,
  readRequirements,
  resolveProjectLevel,
  type IntentRequirements,
  type ProjectHistoryEntry,
} from "./level.js";
import { DEFAULT_LEVEL, type AutonomyLevel } from "./rules.js";

// EN: Outcome of a set: `changed` is false when the level was already in effect.
// RU: Результат установки: `changed` равно false, если уровень уже действовал.
export interface LevelChange {
  readonly scope: "intent" | "project";
  readonly intent: string | null;
  readonly from: AutonomyLevel;
  readonly to: AutonomyLevel;
  readonly changed: boolean;
}

// EN: Who sets the level, why and when.
// RU: Кто устанавливает уровень, почему и когда.
export interface SetRequest {
  readonly to: AutonomyLevel;
  readonly setBy: string;
  readonly reason: string | null;
  readonly at: string;
}

const AUTONOMY_LINE = /^autonomy[ \t]*:/;
const PLAIN_VALUE = /^(autonomy[ \t]*:[ \t]*)[A-Za-z]+([ \t]+#.*)?$/;

// EN: Lines of `text`, each with its own line end (`\n`, `\r\n` or none for the last line).
// RU: Строки `text`, каждая со своим концом строки (`\n`, `\r\n` или без него для последней строки).
function splitLines(text: string): { body: string; eol: string }[] {
  const lines: { body: string; eol: string }[] = [];
  let start = 0;
  while (start < text.length) {
    const end = text.indexOf("\n", start);
    if (end === -1) {
      lines.push({ body: text.slice(start), eol: "" });
      break;
    }
    const crlf = end > start && text[end - 1] === "\r";
    lines.push({
      body: text.slice(start, crlf ? end - 1 : end),
      eol: crlf ? "\r\n" : "\n",
    });
    start = end + 1;
  }
  return lines;
}

/**
 * EN: Rewrites only the `autonomy:` entry of the frontmatter header text (or inserts it before the closing delimiter),
 * EN: keeping every other byte; `null` when the header has a shape this line edit does not handle.
 * RU: Переписывает только запись `autonomy:` в тексте заголовка frontmatter (или вставляет ее перед закрывающим
 * RU: разделителем), сохраняя все остальные байты; `null`, если форма заголовка не поддерживается построчной правкой.
 */
function editHeaderLine(text: string, level: AutonomyLevel): string | null {
  const bom = text.startsWith("﻿") ? "﻿" : "";
  const lines = splitLines(text.slice(bom.length));
  if (lines[0]?.body !== "---") {
    return null;
  }
  const close = lines.findIndex(
    (line, index) => index > 0 && (line.body === "---" || line.body === "..."),
  );
  if (close === -1) {
    return null;
  }
  const keyLines = lines
    .slice(1, close)
    .flatMap((line, offset) =>
      AUTONOMY_LINE.test(line.body) ? [offset + 1] : [],
    );
  const eol = lines[0].eol === "" ? "\n" : lines[0].eol;
  const result = [...lines];
  if (keyLines.length > 1) {
    return null;
  }
  const [position] = keyLines;
  if (position === undefined) {
    result.splice(close, 0, { body: `autonomy: ${level}`, eol });
  } else {
    const line = lines[position] ?? { body: "", eol };
    let end = position + 1;
    while (end < close && /^[ \t]/.test(lines[end]?.body ?? "")) {
      end += 1;
    }
    const plain = end === position + 1 ? PLAIN_VALUE.exec(line.body) : null;
    const body =
      plain === null
        ? `autonomy: ${level}`
        : `${plain[1] ?? "autonomy: "}${level}${plain[2] ?? ""}`;
    result.splice(position, end - position, {
      body,
      eol: line.eol === "" ? eol : line.eol,
    });
  }
  return bom + result.map((line) => line.body + line.eol).join("");
}

/**
 * EN: Bytes of `requirements.md` with `autonomy: <level>`: a line edit when its result parses to the same data with the
 * EN: new level, else a rewrite of the header by the YAML document (the body stays byte-identical in both cases).
 * RU: Байты `requirements.md` с `autonomy: <level>`: построчная правка, если ее результат разбирается в те же данные с
 * RU: новым уровнем, иначе перезапись заголовка через YAML-документ (тело в обоих случаях остается побайтно прежним).
 */
export function withAutonomyKey(
  document: FrontmatterDocument,
  level: AutonomyLevel,
): Buffer {
  const original = document.toBytes();
  const expected = { ...document.data, autonomy: level };
  const edited = editHeaderLine(original.toString("utf8"), level);
  if (edited !== null) {
    try {
      const check = FrontmatterDocument.parse(edited);
      if (
        isDeepStrictEqual(check.data, expected) &&
        check.body.equals(document.body)
      ) {
        return Buffer.from(edited, "utf8");
      }
    } catch {
      // EN: The line edit broke the header; the document rewrite below is used instead.
      // RU: Построчная правка испортила заголовок; вместо нее используется перезапись документа ниже.
    }
  }
  const copy = FrontmatterDocument.parse(original);
  copy.set("autonomy", level);
  return copy.toBytes();
}

function frontmatterOf(requirements: IntentRequirements): FrontmatterDocument {
  const document = requirements.document;
  if (document === null) {
    throw new UsageError(
      `${requirements.file} does not exist; set --intent writes the autonomy key of its frontmatter`,
    );
  }
  if (!document.hasFrontmatter) {
    throw new UsageError(
      `${requirements.file} has no frontmatter (legacy intent); add a frontmatter before set --intent writes the autonomy key`,
    );
  }
  return document;
}

/**
 * EN: Sets the intent level: under the lock of `events.jsonl` the level in effect is resolved again, the
 * EN: `autonomy-change` line is appended and then `requirements.md` is written atomically with only its `autonomy`
 * EN: entry changed. The level in effect equal to `to` writes nothing.
 * RU: Устанавливает уровень намерения: под блокировкой `events.jsonl` действующий уровень определяется заново,
 * RU: дописывается строка `autonomy-change`, затем `requirements.md` атомарно записывается с измененной только записью
 * RU: `autonomy`. Если действующий уровень равен `to`, ничего не пишется.
 */
export async function setIntentLevel(
  root: string,
  intent: string,
  request: SetRequest,
): Promise<LevelChange> {
  // EN: Validation before the lock: missing intent (2), invalid configuration (5), no frontmatter (2).
  // RU: Проверка до блокировки: нет намерения (2), неверная конфигурация (5), нет frontmatter (2).
  const before = await readRequirements(root, intent);
  intentLevelOf(before);
  await resolveProjectLevel(root);
  frontmatterOf(before);
  return withEventLock(root, intent, async (append) => {
    const requirements = await readRequirements(root, intent);
    const own = intentLevelOf(requirements);
    const from = own ?? (await resolveProjectLevel(root)).level;
    const document = frontmatterOf(requirements);
    const change: LevelChange = {
      scope: "intent",
      intent,
      from,
      to: request.to,
      changed: from !== request.to,
    };
    if (!change.changed) {
      return change;
    }
    const bytes = withAutonomyKey(document, request.to);
    const logged = await auditLogEnabled(root);
    const record = {
      type: "autonomy-change",
      intent,
      scope: "intent",
      from,
      to: request.to,
      set_by: request.setBy,
      reason: request.reason,
      at: request.at,
    };
    if (logged) {
      await append(record);
    }
    await writeAtomic(requirements.path, bytes);
    return change;
  });
}

/**
 * EN: Sets the project default: under the lock `memory-bank/autonomy.yaml.lock` the file is read again, `default_level`
 * EN: is set and `{from, to, set_by, reason, at}` appended to `history` (comments kept), then the file is written
 * EN: atomically; it is created with `schema: aidlc-autonomy/v1` when absent. The default in effect equal to `to`
 * EN: writes nothing.
 * RU: Устанавливает уровень проекта: под блокировкой `memory-bank/autonomy.yaml.lock` файл читается заново,
 * RU: задается `default_level` и в `history` добавляется `{from, to, set_by, reason, at}` (комментарии сохраняются),
 * RU: затем файл записывается атомарно; при отсутствии он создается с `schema: aidlc-autonomy/v1`. Если действующий
 * RU: уровень равен `to`, ничего не пишется.
 */
export async function setProjectLevel(
  root: string,
  request: SetRequest,
): Promise<LevelChange> {
  await readProjectLayers(root);
  const path = join(root, PROJECT_FILE);
  return withLock(`${path}.lock`, async () => {
    // EN: The rewrite starts from the project file alone, so personal keys never enter it.
    // RU: Перезапись исходит только из файла проекта, поэтому персональные ключи в него не попадают.
    const { own: project } = await readProjectLayers(root);
    const from = project?.level ?? DEFAULT_LEVEL;
    const change: LevelChange = {
      scope: "project",
      intent: null,
      from,
      to: request.to,
      changed: from !== request.to,
    };
    if (!change.changed) {
      return change;
    }
    const entry: ProjectHistoryEntry = {
      from,
      to: request.to,
      set_by: request.setBy,
      reason: request.reason,
      at: request.at,
    };
    let document: Document;
    if (project === null) {
      document = new Document({
        schema: PROJECT_SCHEMA,
        default_level: request.to,
        history: [entry],
      });
    } else {
      document = project.document;
      document.set("default_level", request.to);
      if (isSeq(document.get("history", true))) {
        document.addIn(["history"], document.createNode(entry));
      } else {
        document.set("history", document.createNode([entry]));
      }
    }
    await writeAtomic(path, document.toString({ lineWidth: 0 }));
    return change;
  });
}
