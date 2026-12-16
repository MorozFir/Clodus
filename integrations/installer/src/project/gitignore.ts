// EN: Managed block of `.gitignore`: personal files and runtime state of the toolkit.
// RU: Управляемый блок `.gitignore`: личные файлы и рабочее состояние инструментария.

/**
 * EN: First marker line of the block.
 * RU: Первая маркерная строка блока.
 */
export const BLOCK_BEGIN = "# >>> clodus managed block >>>";

/**
 * EN: Last marker line of the block.
 * RU: Последняя маркерная строка блока.
 */
export const BLOCK_END = "# <<< clodus managed block <<<";

/**
 * EN: Ignored entries: personal settings and runtime state. The install manifest is intentionally absent.
 * RU: Игнорируемые записи: личные настройки и рабочее состояние. Манифест установки намеренно отсутствует.
 */
export const IGNORE_ENTRIES: readonly string[] = [
  "CLAUDE.local.md",
  "memory-bank/*.local.yaml",
  ".claude/settings.local.json",
  ".clodus/state.db*",
  ".clodus/audit.log",
  ".clodus/mcp-grants.json*",
  ".clodus/state.lock*",
  ".aidlc-sync/",
  "memory-bank/model-selection.state.yaml",
  "memory-bank/bolts/*/model-runs.state.json",
  "memory-bank/bolts/*/run/",
  "memory-bank/intents/*/run-state.json",
  "memory-bank/intents/*/.run-lock/",
];

/**
 * EN: Raised when the block markers of an existing `.gitignore` are inconsistent.
 * RU: Выбрасывается, когда маркеры блока существующего `.gitignore` противоречивы.
 */
export class GitignoreBlockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GitignoreBlockError";
  }
}

/**
 * EN: Returns the new `.gitignore` text with the block set; only the block content changes, a missing block is
 * EN: appended. Throws GitignoreBlockError for an unterminated, reversed or repeated block.
 * RU: Возвращает новый текст `.gitignore` с установленным блоком; меняется только содержимое блока, отсутствующий
 * RU: блок добавляется в конец. Выбрасывает GitignoreBlockError для незавершенного, перевернутого или повторного блока.
 */
export function applyGitignoreBlock(current: string): string {
  const eol = current.includes("\r\n") ? "\r\n" : "\n";
  const lines = current === "" ? [] : current.split(/\r?\n/);
  const begins = lines.flatMap((l, i) => (l.trim() === BLOCK_BEGIN ? [i] : []));
  const ends = lines.flatMap((l, i) => (l.trim() === BLOCK_END ? [i] : []));
  const block = [BLOCK_BEGIN, ...IGNORE_ENTRIES, BLOCK_END];
  if (begins.length === 0 && ends.length === 0) {
    const body = lines.at(-1) === "" ? lines.slice(0, -1) : lines;
    return [...body, ...(body.length > 0 ? [""] : []), ...block].join(eol) + eol;
  }
  const [begin] = begins;
  const [end] = ends;
  if (
    begins.length !== 1 ||
    ends.length !== 1 ||
    begin === undefined ||
    end === undefined ||
    end < begin
  ) {
    throw new GitignoreBlockError(
      ".gitignore has an unterminated, reversed or repeated clodus block",
    );
  }
  return [...lines.slice(0, begin), ...block, ...lines.slice(end + 1)].join(eol);
}
