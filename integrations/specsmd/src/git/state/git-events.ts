import { existsSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { writeAtomic } from "../../shared/fs-atomic.js";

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

/**
 * EN: Appends a row to the table `| Timestamp | Event | Branch | Worktree | Commit |`, creating the table when absent.
 * RU: Добавляет строку в таблицу `| Timestamp | Event | Branch | Worktree | Commit |`, создавая таблицу при отсутствии.
 */
export async function appendGitEvent(
  logFile: string,
  event: GitEvent,
): Promise<void> {
  const exists = existsSync(logFile);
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
