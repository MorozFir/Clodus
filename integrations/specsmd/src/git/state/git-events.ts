import { lstat, mkdir, readFile } from "node:fs/promises";
import { dirname, sep } from "node:path";
import { writeAtomic } from "../../shared/fs-atomic.js";
import { RefusalError } from "../errors.js";

// EN: Git events table of `inception-log.md` and `construction-log.md`.
// RU: Таблица событий git в `inception-log.md` и `construction-log.md`.

export interface GitEvent {
  /** EN: ISO 8601 UTC with seconds precision. RU: ISO 8601 UTC с точностью до секунд. */
  readonly timestamp: string;
  readonly event: string;
  readonly branch: string;
  readonly worktree: string;
  readonly commit: string;
}

const HEADER = "| Timestamp | Event | Branch | Worktree | Commit |";
const SEPARATOR = "|-----------|-------|--------|----------|--------|";
const HEADER_LINE =
  /^\|\s*Timestamp\s*\|\s*Event\s*\|\s*Branch\s*\|\s*Worktree\s*\|\s*Commit\s*\|\s*$/;

// EN: A cell must not contain the column separator or a line break.
// RU: Ячейка не должна содержать разделитель столбцов или перевод строки.
function cell(value: string): string {
  return value.replaceAll("|", "\\|").replace(/\s*\r?\n\s*/g, " ");
}

function rowOf(event: GitEvent): string {
  return `| ${[event.timestamp, event.event, event.branch, event.worktree, event.commit].map(cell).join(" | ")} |`;
}

// EN: True when the log exists; a symbolic link (also a dangling one) is refused (exit 3) because the write must not
// EN: leave the directory of the log.
// RU: Истина, если журнал существует; символическая ссылка (в том числе висячая) отклоняется (код 3), так как запись
// RU: не должна выходить за каталог журнала.
async function logExists(logFile: string): Promise<boolean> {
  try {
    const info = await lstat(logFile);
    if (info.isSymbolicLink()) {
      throw new RefusalError(
        `git events log ${logFile} is a symbolic link; refusing to write through it`,
      );
    }
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return false;
    }
    throw error;
  }
}

// EN: Refuses (exit 3) a symbolic link among the directories of the log path below `memory-bank` (or the parent
// EN: directory when the path has no such component): the write must not leave the work tree.
// RU: Отклоняет (код 3) символическую ссылку среди каталогов пути журнала ниже `memory-bank` (либо родительский
// RU: каталог, если такого компонента нет): запись не должна выходить за рабочее дерево.
async function assertDirectoriesNotLinked(logFile: string): Promise<void> {
  const directory = dirname(logFile);
  const parts = directory.split(sep);
  const anchor = parts.lastIndexOf("memory-bank");
  const from = anchor === -1 ? parts.length : anchor + 1;
  for (let end = from; end <= parts.length; end += 1) {
    const path = parts.slice(0, end).join(sep) || sep;
    try {
      if ((await lstat(path)).isSymbolicLink()) {
        throw new RefusalError(
          `directory ${path} on the path of git events log ${logFile} is a symbolic link; refusing to write through it`,
        );
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return;
      }
      throw error;
    }
  }
}

/**
 * EN: Appends a row to the table `| Timestamp | Event | Branch | Worktree | Commit |`, creating the table when absent.
 * RU: Добавляет строку в таблицу `| Timestamp | Event | Branch | Worktree | Commit |`, создавая таблицу при отсутствии.
 */
export async function appendGitEvent(
  logFile: string,
  event: GitEvent,
): Promise<void> {
  await assertDirectoriesNotLinked(logFile);
  const exists = await logExists(logFile);
  const text = exists ? await readFile(logFile, "utf8") : "";
  const lines = text.split("\n");
  const header = lines.findIndex((line) => HEADER_LINE.test(line));
  let next: string;
  if (header === -1) {
    const lead =
      text === "" || text.endsWith("\n\n")
        ? ""
        : text.endsWith("\n")
          ? "\n"
          : "\n\n";
    next = `${text}${lead}## Git events\n\n${HEADER}\n${SEPARATOR}\n${rowOf(event)}\n`;
  } else {
    let last = header + 1;
    while ((lines[last + 1] ?? "").startsWith("|")) {
      last += 1;
    }
    lines.splice(last + 1, 0, rowOf(event));
    next = lines.join("\n");
  }
  await mkdir(dirname(logFile), { recursive: true });
  await writeAtomic(logFile, next);
}

/**
 * EN: Rows of the git events table of a log text; empty when the table is absent. A cell keeps the text between its
 * EN: separators without the escape of `|`.
 * RU: Строки таблицы событий git в тексте журнала; пусто, если таблицы нет. Ячейка хранит текст между разделителями без
 * RU: экранирования `|`.
 */
export function parseGitEvents(text: string): GitEvent[] {
  const lines = text.split("\n");
  const header = lines.findIndex((line) => HEADER_LINE.test(line));
  if (header === -1) {
    return [];
  }
  const events: GitEvent[] = [];
  for (const line of lines.slice(header + 2)) {
    if (!line.startsWith("|")) {
      break;
    }
    const clean = line.replace(/\r$/, "");
    const cells = clean
      .slice(1, clean.lastIndexOf("|"))
      .split(/(?<!\\)\|/)
      .map((item) => item.trim().replaceAll("\\|", "|"));
    events.push({
      timestamp: cells[0] ?? "",
      event: cells[1] ?? "",
      branch: cells[2] ?? "",
      worktree: cells[3] ?? "",
      commit: cells[4] ?? "",
    });
  }
  return events;
}
