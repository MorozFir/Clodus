// EN: Heuristic command line parser for the Bash guard (design 6.3, 10.1 risk 1). It splits a command line into simple
// EN: commands, tokenizes with quote handling, extracts redirects, skips heredoc bodies, inspects command substitutions and
// EN: unwraps `bash -c` / `eval` once. It is not a shell: variables, globs and functions are not expanded.
// RU: Эвристический разборщик командной строки для защиты Bash (дизайн 6.3, 10.1 риск 1). Он делит строку на простые
// RU: команды, разбирает слова с кавычками, извлекает перенаправления, пропускает тела heredoc, просматривает подстановки
// RU: команд и однократно раскрывает `bash -c` / `eval`. Это не оболочка: переменные, шаблоны и функции не раскрываются.

export interface Redirect {
  // EN: Operator including a descriptor prefix: `>`, `>>`, `>|`, `&>`, `2>`, `2>&`, `>&`, `<`, `<<`, `<<-`, `<<<`.
  // RU: Оператор вместе с префиксом дескриптора: `>`, `>>`, `>|`, `&>`, `2>`, `2>&`, `>&`, `<`, `<<`, `<<-`, `<<<`.
  readonly op: string;
  readonly target: string;
}

export interface SimpleCommand {
  readonly assignments: readonly string[];
  readonly words: readonly string[];
  readonly redirects: readonly Redirect[];
  // EN: A shell wrapper left after the single unwrap level: its inner string was not inspected.
  // RU: Обертка оболочки, оставшаяся после единственного уровня раскрытия: ее внутренняя строка не проверялась.
  readonly opaque: boolean;
}

export interface ParsedCommandLine {
  readonly commands: readonly SimpleCommand[];
  readonly unparsable: boolean;
}

const SHELLS = new Set(["bash", "sh", "zsh", "dash", "ksh"]);
const RESERVED = new Set([
  "{",
  "}",
  "!",
  "if",
  "then",
  "elif",
  "else",
  "do",
  "while",
  "until",
  "time",
  "command",
  "exec",
  "nohup",
]);
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;
const MAX_DEPTH = 4;

interface Pending {
  op: string;
  heredoc: boolean;
  stripTabs: boolean;
}

interface Heredoc {
  delimiter: string;
  stripTabs: boolean;
}

interface Scan {
  commands: SimpleCommand[];
  substitutions: string[];
  unparsable: boolean;
}

const baseName = (word: string): string =>
  word.slice(word.lastIndexOf("/") + 1);

// EN: Index just after the parenthesis that closes a `$(`; the text from `start` is inside the substitution.
// RU: Индекс сразу после скобки, закрывающей `$(`; текст с позиции `start` находится внутри подстановки.
function closeParen(text: string, start: number): number {
  let depth = 1;
  let index = start;
  while (index < text.length) {
    const char = text[index];
    if (char === "\\") {
      index += 2;
      continue;
    }
    if (char === "'") {
      const end = text.indexOf("'", index + 1);
      index = end === -1 ? text.length : end + 1;
      continue;
    }
    if (char === '"') {
      index += 1;
      while (index < text.length && text[index] !== '"') {
        index += text[index] === "\\" ? 2 : 1;
      }
      index += 1;
      continue;
    }
    if (char === "(") {
      depth += 1;
    } else if (char === ")") {
      depth -= 1;
      if (depth === 0) {
        return index + 1;
      }
    }
    index += 1;
  }
  return -1;
}

function scan(text: string): Scan {
  const commands: SimpleCommand[] = [];
  const substitutions: string[] = [];
  let unparsable = false;
  let assignments: string[] = [];
  let words: string[] = [];
  let redirects: Redirect[] = [];
  let pending: Pending | null = null;
  const heredocs: Heredoc[] = [];
  let buffer = "";
  let inWord = false;
  // EN: The word consists only of unquoted digits so far: a descriptor prefix if `>` or `<` follows at once.
  // RU: Слово пока состоит только из цифр без кавычек: префикс дескриптора, если сразу идет `>` или `<`.
  let digitsOnly = true;
  let index = 0;

  const endWord = (): void => {
    if (!inWord) {
      return;
    }
    const value = buffer;
    buffer = "";
    inWord = false;
    digitsOnly = true;
    if (pending !== null) {
      redirects.push({ op: pending.op, target: value });
      if (pending.heredoc) {
        heredocs.push({ delimiter: value, stripTabs: pending.stripTabs });
      }
      pending = null;
      return;
    }
    if (words.length === 0 && ASSIGNMENT.test(value)) {
      assignments.push(value);
      return;
    }
    words.push(value);
  };

  const endCommand = (): void => {
    endWord();
    pending = null;
    while (words.length > 0 && RESERVED.has(words[0] ?? "")) {
      words = words.slice(1);
    }
    if (assignments.length > 0 || words.length > 0 || redirects.length > 0) {
      commands.push({ assignments, words, redirects, opaque: false });
    }
    assignments = [];
    words = [];
    redirects = [];
  };

  const append = (char: string, plain: boolean): void => {
    if (!inWord) {
      inWord = true;
      digitsOnly = true;
    }
    if (!plain || !/[0-9]/.test(char)) {
      digitsOnly = false;
    }
    buffer += char;
  };

  const substitution = (open: number, closeIndex: number): void => {
    substitutions.push(text.slice(open, closeIndex));
  };

  // EN: Skips the bodies of the heredocs announced on the line that just ended.
  // RU: Пропускает тела heredoc, объявленных в только что закончившейся строке.
  const skipHeredocs = (): void => {
    for (const heredoc of heredocs.splice(0)) {
      for (;;) {
        if (index >= text.length) {
          break;
        }
        let end = text.indexOf("\n", index);
        if (end === -1) {
          end = text.length;
        }
        let line = text.slice(index, end);
        index = Math.min(end + 1, text.length);
        if (heredoc.stripTabs) {
          line = line.replace(/^\t+/, "");
        }
        if (line === heredoc.delimiter) {
          break;
        }
      }
    }
  };

  while (index < text.length) {
    const char = text[index] ?? "";
    const next = text[index + 1] ?? "";
    if (char === "\\") {
      if (next === "\n") {
        index += 2;
        continue;
      }
      if (index + 1 < text.length) {
        append(next, false);
      }
      index += 2;
      continue;
    }
    if (char === "'") {
      const end = text.indexOf("'", index + 1);
      if (end === -1) {
        unparsable = true;
        if (!inWord) {
          inWord = true;
        }
        buffer += text.slice(index + 1);
        index = text.length;
        break;
      }
      if (!inWord) {
        inWord = true;
      }
      digitsOnly = false;
      buffer += text.slice(index + 1, end);
      index = end + 1;
      continue;
    }
    if (char === '"') {
      if (!inWord) {
        inWord = true;
      }
      digitsOnly = false;
      index += 1;
      let closed = false;
      while (index < text.length) {
        const inner = text[index] ?? "";
        if (inner === '"') {
          closed = true;
          index += 1;
          break;
        }
        if (inner === "\\" && index + 1 < text.length) {
          const escaped = text[index + 1] ?? "";
          buffer += escaped === "\n" ? "" : escaped;
          index += 2;
          continue;
        }
        if (inner === "$" && text[index + 1] === "(") {
          const close = closeParen(text, index + 2);
          if (close === -1) {
            unparsable = true;
            buffer += text.slice(index);
            index = text.length;
            break;
          }
          substitution(index + 2, close - 1);
          buffer += text.slice(index, close);
          index = close;
          continue;
        }
        if (inner === "`") {
          const close = text.indexOf("`", index + 1);
          if (close === -1) {
            unparsable = true;
            buffer += text.slice(index);
            index = text.length;
            break;
          }
          substitution(index + 1, close);
          buffer += text.slice(index, close + 1);
          index = close + 1;
          continue;
        }
        buffer += inner;
        index += 1;
      }
      if (!closed) {
        unparsable = true;
      }
      continue;
    }
    if (char === "$" && next === "(") {
      const close = closeParen(text, index + 2);
      if (close === -1) {
        unparsable = true;
        append(text.slice(index), false);
        index = text.length;
        break;
      }
      substitution(index + 2, close - 1);
      for (const piece of text.slice(index, close)) {
        append(piece, false);
      }
      index = close;
      continue;
    }
    if (char === "`") {
      const close = text.indexOf("`", index + 1);
      if (close === -1) {
        unparsable = true;
        append(text.slice(index), false);
        index = text.length;
        break;
      }
      substitution(index + 1, close);
      for (const piece of text.slice(index, close + 1)) {
        append(piece, false);
      }
      index = close + 1;
      continue;
    }
    if (char === " " || char === "\t") {
      endWord();
      index += 1;
      continue;
    }
    if (char === "\n") {
      endCommand();
      index += 1;
      skipHeredocs();
      continue;
    }
    if (char === "#" && !inWord) {
      const end = text.indexOf("\n", index);
      index = end === -1 ? text.length : end;
      continue;
    }
    if (char === ";" || char === "(" || char === ")" || char === "|") {
      endCommand();
      index += 1;
      continue;
    }
    if (char === "&") {
      if (next === ">") {
        const op = text[index + 2] === ">" ? "&>>" : "&>";
        endWord();
        pending = { op, heredoc: false, stripTabs: false };
        index += op.length;
        continue;
      }
      endCommand();
      index += 1;
      continue;
    }
    if (char === ">" || char === "<") {
      let prefix = "";
      if (inWord && digitsOnly && pending === null) {
        prefix = buffer;
        buffer = "";
        inWord = false;
        digitsOnly = true;
      } else {
        endWord();
      }
      let op = char;
      if (char === ">") {
        if (next === ">") {
          op = ">>";
        } else if (next === "|") {
          op = ">|";
        } else if (next === "&") {
          op = ">&";
        }
      } else if (next === "<") {
        op =
          text[index + 2] === "<"
            ? "<<<"
            : text[index + 2] === "-"
              ? "<<-"
              : "<<";
      } else if (next === "&") {
        op = "<&";
      }
      pending = {
        op: `${prefix}${op}`,
        heredoc: op === "<<" || op === "<<-",
        stripTabs: op === "<<-",
      };
      index += op.length;
      continue;
    }
    append(char, true);
    index += 1;
  }
  endCommand();
  return { commands, substitutions, unparsable };
}

// EN: The inner string of `bash -c <string>` / `eval <args>`, or `null` when the command is not such a wrapper.
// RU: Внутренняя строка `bash -c <строка>` / `eval <аргументы>` или `null`, если команда не является такой оберткой.
function wrapperString(words: readonly string[]): string | null {
  const name = baseName(words[0] ?? "");
  if (name === "eval") {
    return words.length > 1 ? words.slice(1).join(" ") : null;
  }
  if (!SHELLS.has(name)) {
    return null;
  }
  for (let position = 1; position < words.length; position += 1) {
    const word = words[position] ?? "";
    if (!/^-[A-Za-z]+$/.test(word)) {
      return null;
    }
    if (word.includes("c")) {
      return words[position + 1] ?? null;
    }
  }
  return null;
}

function parseAt(text: string, depth: number): ParsedCommandLine {
  const scanned = scan(text);
  let unparsable = scanned.unparsable;
  const commands: SimpleCommand[] = [];
  for (const command of scanned.commands) {
    const inner = wrapperString(command.words);
    if (inner === null) {
      commands.push(command);
      continue;
    }
    if (depth >= 1) {
      commands.push({ ...command, opaque: true });
      continue;
    }
    const unwrapped = parseAt(inner, depth + 1);
    unparsable = unparsable || unwrapped.unparsable;
    commands.push(...unwrapped.commands);
    if (command.redirects.length > 0 || command.assignments.length > 0) {
      commands.push({
        assignments: command.assignments,
        words: [],
        redirects: command.redirects,
        opaque: false,
      });
    }
  }
  if (depth < MAX_DEPTH) {
    for (const inner of scanned.substitutions) {
      const nested = parseAt(inner, depth + 1);
      unparsable = unparsable || nested.unparsable;
      commands.push(...nested.commands);
    }
  }
  return { commands, unparsable };
}

/**
 * EN: Parses a command line into simple commands. Never throws: unbalanced quotes set `unparsable`.
 * RU: Разбирает командную строку на простые команды. Не бросает исключений: незакрытые кавычки выставляют `unparsable`.
 */
export function parseCommandLine(text: string): ParsedCommandLine {
  return parseAt(text, 0);
}
