// EN: Handler of `aidlc-gate stub-files` (story stub-files-amend): replaces `config.stub_files` of the snapshot of a
// EN: running bolt in `planning`, or in `test-authoring` while no red gate has run, and logs the change as history
// EN: event `stub-files`.
// RU: Обработчик `aidlc-gate stub-files` (история stub-files-amend): заменяет `config.stub_files` снимка запущенного
// RU: болта в `planning` или в `test-authoring`, пока красные ворота не запускались, и записывает изменение как событие
// RU: истории `stub-files`.
import type { CommandContext, CommandOutcome } from "../../shared/cli.js";
import { UsageError } from "../../shared/errors.js";
import {
  loadState,
  locked,
  nowOf,
  openContext,
  repoPath,
  reply,
  saveState,
  type Clock,
} from "./context.js";
import { logEvent } from "./state.js";
import type { LoopState } from "./types.js";

// EN: Whether the text holds a control character (C0, DEL or C1); such an entry is never a file of the repository.
// RU: Есть ли в тексте управляющий символ (C0, DEL или C1); такой элемент никогда не является файлом репозитория.
function hasControlCharacter(text: string): boolean {
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) {
      return true;
    }
  }
  return false;
}

/**
 * EN: Why an entry is not a repo-relative file path, or `null` when it is: no control character, no absolute prefix
 * EN: (`/`, `\`, drive letter), no empty, `.` or `..` segment.
 * RU: Почему элемент не является путем файла относительно репозитория, либо `null`, если является: без управляющих
 * RU: символов, без абсолютного префикса (`/`, `\`, буква диска), без пустых сегментов, `.` и `..`.
 */
function entryRefusal(entry: string): string | null {
  if (hasControlCharacter(entry)) {
    return "it contains a control character";
  }
  if (
    entry.startsWith("/") ||
    entry.startsWith("\\") ||
    /^[A-Za-z]:/.test(entry)
  ) {
    return "it is an absolute path";
  }
  const segments = entry.split(/[/\\]/);
  if (segments.includes("..")) {
    return "it leaves the repository (.. segment)";
  }
  if (segments.some((segment) => segment === "" || segment === ".")) {
    return "it is not a normalized path (empty or . segment)";
  }
  return null;
}

/**
 * EN: Parses `--files`: comma-separated entries, trimmed, deduplicated with their order kept; a blank value gives the
 * EN: empty list, an empty item or an invalid entry is a usage error that names the entry.
 * RU: Разбирает `--files`: элементы через запятую, с обрезкой пробелов и без повторов с сохранением порядка; пустое
 * RU: значение дает пустой список, пустой элемент или недопустимый элемент - ошибка использования с названием элемента.
 */
export function parseStubFiles(value: string): string[] {
  if (value.trim() === "") {
    return [];
  }
  const entries = value.split(",").map((item) => item.trim());
  for (const entry of entries) {
    if (entry === "") {
      throw new UsageError(
        "--files must be a list of files without empty items",
      );
    }
    const refusal = entryRefusal(entry);
    if (refusal !== null) {
      throw new UsageError(
        `--files: entry ${JSON.stringify(entry)} is refused: ${refusal}; entries are repo-relative file paths`,
      );
    }
  }
  return [...new Set(entries)];
}

// EN: Why the snapshot of this state cannot be amended, or `null` when it can.
// RU: Почему снимок этого состояния нельзя изменить, либо `null`, если можно.
function phaseRefusal(state: LoopState): string | null {
  if (state.phase === "planning") {
    return null;
  }
  if (state.phase === "test-authoring") {
    return state.last_red === null
      ? null
      : `stub-files is refused in phase test-authoring after a red attempt (${state.last_red.path}): the declared stubs are fixed once red has run`;
  }
  return `stub-files is refused in phase ${state.phase}; allowed: planning, test-authoring before red`;
}

const listText = (files: readonly string[]): string =>
  files.length === 0 ? "(none)" : files.join(", ");

/**
 * EN: `aidlc-gate stub-files --bolt <id> --files <a,b,...>`: entries are trimmed, deduplicated in order, repo-relative,
 * EN: without `..`, absolute prefix or control characters; any other phase, or `test-authoring` after a red attempt,
 * EN: is refused with the phase named. An amend to the same list changes nothing and logs nothing.
 * RU: `aidlc-gate stub-files --bolt <id> --files <a,b,...>`: элементы обрезаются, повторы удаляются с сохранением
 * RU: порядка, пути относительно репозитория, без `..`, абсолютного префикса и управляющих символов; любая другая фаза
 * RU: или `test-authoring` после попытки red отклоняется с названием фазы. Поправка на тот же список ничего не меняет
 * RU: и ничего не записывает.
 */
export async function runStubFiles(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  const after = parseStubFiles(cmd.requireString("files"));
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    const refusal = phaseRefusal(state);
    if (refusal !== null) {
      throw new UsageError(refusal);
    }
    const before = [...state.config.stub_files];
    if (
      before.length === after.length &&
      before.every((file, index) => file === after[index])
    ) {
      return reply(ctx, state, "stub-files", {
        result: { stub_files: after, changed: false },
        lines: [`stub files unchanged: ${listText(after)}`],
      });
    }
    const next = logEvent(
      { ...state, config: { ...state.config, stub_files: after } },
      nowOf(ctx),
      "stub-files",
      `${listText(before)} -> ${listText(after)}`,
    );
    await saveState(ctx, next);
    return reply(ctx, next, "stub-files", {
      artifacts: [repoPath(ctx, ctx.paths.statePath)],
      result: { stub_files: after, previous: before, changed: true },
      lines: [`stub files: ${listText(before)} -> ${listText(after)}`],
    });
  });
}
