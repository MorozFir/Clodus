// EN: Heuristic command line parser for the Bash guard (design 6.3, 10.1 risk 1). It splits a command line into simple
// EN: commands, tokenizes with quote handling, extracts redirects, skips heredoc bodies, inspects command substitutions and
// EN: unwraps `bash -c` / `eval` once. It is not a shell: variables, globs and functions are not expanded.
// RU: Эвристический разборщик командной строки для защиты Bash (дизайн 6.3, 10.1 риск 1). Он делит строку на простые
// RU: команды, разбирает слова с кавычками, извлекает перенаправления, пропускает тела heredoc, просматривает подстановки
// RU: команд и однократно раскрывает `bash -c` / `eval`. Это не оболочка: переменные, шаблоны и функции не раскрываются.

export interface Redirect {
  // EN: Operator including a descriptor prefix: `>`, `>>`, `>|`, `&>`, `2>`, `2>&`, `>&`, `<`, `<>`, `<<`, `<<-`, `<<<`.
  // RU: Оператор вместе с префиксом дескриптора: `>`, `>>`, `>|`, `&>`, `2>`, `2>&`, `>&`, `<`, `<>`, `<<`, `<<-`, `<<<`.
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
  // EN: The command runs in the background (its list ends with a single `&`): later commands may run before it finishes.
  // RU: Команда выполняется в фоне (ее список заканчивается одиночным `&`): последующие команды могут выполниться раньше ее завершения.
  readonly background?: boolean;
  // EN: Ids of the subshell scopes that hold the command, outermost first (a subshell, a pipeline element, a background
  // EN: list, a command substitution): a `cd` inside a scope does not outlive it. Absent when the command has no scope.
  // RU: Идентификаторы областей подоболочек, содержащих команду, от внешней к внутренней (подоболочка, элемент конвейера,
  // RU: фоновый список, подстановка команд): `cd` внутри области не переживает ее. Отсутствует, если областей нет.
  readonly frames?: readonly number[];
}

export interface ParsedCommandLine {
  readonly commands: readonly SimpleCommand[];
  readonly unparsable: boolean;
  // EN: Arithmetic text or an open `${` holds a `git` or `gh` word, so what runs is hidden. Present only when true.
  // RU: Арифметический текст или открытая `${` содержит слово `git` или `gh`, поэтому выполняемое скрыто. Только если true.
  readonly isAmbiguous?: boolean;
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

// EN: A command under construction with the texts of the command substitutions found inside it.
// RU: Строящаяся команда с текстами подстановок команд, найденных внутри нее.
interface Built {
  assignments: string[];
  words: string[];
  redirects: Redirect[];
  background: boolean;
  frames: number[];
  subs: string[];
}

// EN: A group `{ ...; }` or a subshell `( ... )` open at the moment; `list` holds the units of the current list, so a
// EN: following `|` or `&` can mark them as run in a subshell.
// RU: Открытая сейчас группа `{ ...; }` или подоболочка `( ... )`; `list` хранит единицы текущего списка, чтобы
// RU: следующий `|` или `&` мог пометить их как выполняемые в подоболочке.
interface Level {
  readonly parent: Level | null;
  readonly frame: number;
  readonly group: boolean;
  afterPipe: boolean;
  lastFrame: number | null;
  listFrames: number[];
  listCommands: Built[];
  readonly all: Built[];
}

interface Scan {
  commands: Built[];
  orphans: string[];
  isolated: ReadonlySet<number>;
  unparsable: boolean;
  isAmbiguous: boolean;
}

let frameCounter = 0;
const newFrame = (): number => {
  frameCounter += 1;
  return frameCounter;
};

const baseName = (word: string): string =>
  word.slice(word.lastIndexOf("/") + 1);

// EN: Heredoc operator at a position: `<<` or `<<-`, blanks, then a plain, single- or double-quoted delimiter.
// RU: Оператор heredoc в позиции: `<<` или `<<-`, пробелы, затем разделитель без кавычек, в одинарных или двойных кавычках.
const HEREDOC_OPERATOR =
  /<<(-?)[ \t]*(?:'([^'\n]*)'|"([^"\n]*)"|\\?([A-Za-z0-9_][\w-]*))/y;

// EN: Index just after the backtick that closes the backtick substitution opened at `open`, or -1. A backslash escapes the
// EN: next character, so an escaped backtick does not close it.
// RU: Индекс сразу после обратной кавычки, закрывающей подстановку, открытую в `open`, либо -1. Обратная косая черта
// RU: экранирует следующий символ, поэтому экранированная обратная кавычка её не закрывает.
function skipBacktick(text: string, open: number): number {
  let index = open + 1;
  while (index < text.length) {
    if (text[index] === "\\") {
      index += 2;
    } else if (text[index] === "`") {
      return index + 1;
    } else {
      index += 1;
    }
  }
  return -1;
}

// EN: Index just after the `'` that closes an ANSI-C quoted string `$'...'` whose text starts at `start` (just after
// EN: `$'`), or -1. As in bash, a backslash escapes the next character, so `\'` does not close the string.
// RU: Индекс сразу после `'`, закрывающей строку в кавычках ANSI-C `$'...'`, текст которой начинается с `start` (после
// RU: `$'`), либо -1. Как в bash, обратная косая черта экранирует следующий символ, поэтому `\'` строку не закрывает.
function closeAnsiC(text: string, start: number): number {
  let index = start;
  while (index < text.length) {
    const char = text[index];
    if (char === "\\") {
      index += 2;
    } else if (char === "'") {
      return index + 1;
    } else {
      index += 1;
    }
  }
  return -1;
}

// EN: Index just after a `$$` (the special parameter, read as a pair as bash reads it) or an ANSI-C quoted string `$'...'`
// EN: at `index`; -1 when the ANSI-C quoted string does not close; `null` when neither starts at `index`.
// RU: Индекс сразу после `$$` (специальный параметр, читается парой, как его читает bash) или строки в кавычках ANSI-C
// RU: `$'...'` в позиции `index`; -1, если строка в кавычках ANSI-C не закрывается; `null`, если ни то ни другое не
// RU: начинается в `index`.
function skipDollarQuote(text: string, index: number): number | null {
  if (text[index] !== "$") {
    return null;
  }
  if (text[index + 1] === "$") {
    return index + 2;
  }
  return text[index + 1] === "'" ? closeAnsiC(text, index + 2) : null;
}

// EN: Named escapes of ANSI-C quoting and the characters they stand for.
// RU: Именованные escape-последовательности кавычек ANSI-C и символы, которые они обозначают.
const ANSI_C_NAMED: Readonly<Record<string, string>> = {
  a: "\x07",
  b: "\b",
  e: "\x1b",
  E: "\x1b",
  f: "\f",
  n: "\n",
  r: "\r",
  t: "\t",
  v: "\v",
  "\\": "\\",
  "'": "'",
  '"': '"',
  "?": "?",
};

// EN: Value of the run of at most `limit` digits of the given base that starts at `start`, and the number of digits read.
// RU: Значение серии не более чем из `limit` цифр заданного основания, начинающейся с `start`, и число прочитанных цифр.
function readDigits(
  body: string,
  start: number,
  limit: number,
  base: 8 | 16,
): { readonly value: number; readonly length: number } {
  const digit = base === 8 ? /^[0-7]$/ : /^[0-9A-Fa-f]$/;
  let value = 0;
  let length = 0;
  while (length < limit && digit.test(body.charAt(start + length))) {
    value = value * base + Number.parseInt(body.charAt(start + length), base);
    length += 1;
  }
  return { value, length };
}

// EN: Text of one byte value: an ASCII character below 0x80, else the character with the same code (Latin-1), since a
// EN: JavaScript string holds characters, not bytes.
// RU: Текст одного значения байта: символ ASCII ниже 0x80, иначе символ с тем же кодом (Latin-1), так как строка
// RU: JavaScript содержит символы, а не байты.
const byteText = (value: number): string => String.fromCharCode(value & 0xff);

// EN: Bytes of the UTF-8 encoding of a character.
// RU: Байты кодировки UTF-8 символа.
const utf8Bytes = (char: string): number[] => [
  ...new TextEncoder().encode(char),
];

// EN: Result of decoding an ANSI-C quoted string: the decoded text; whether a decoded NUL ended it; whether it holds an
// EN: escape whose value differs between shells, so the word the program receives is not known.
// RU: Результат декодирования строки в кавычках ANSI-C: декодированный текст; закончил ли его декодированный NUL; есть ли
// RU: в нем escape-последовательность, значение которой различается в разных оболочках, так что слово программы неизвестно.
interface AnsiC {
  readonly text: string;
  readonly endsAtNul: boolean;
  readonly isShellDependent: boolean;
}

// EN: Decodes the text between `$'` and `'` as bash does (`ansicstr`): named escapes, `\ooo` (at most 3 octal digits),
// EN: `\xHH` (at most 2 hex digits), `\uHHHH`, `\UHHHHHHHH` and `\cX`. An unknown escape, and `\x`, `\u`, `\U` without
// EN: digits, keep the backslash and the character. A decoded NUL ends the decoded text, as the C string of bash does.
// EN: The brace hex form `\x{H...}` is decoded by bash but not by zsh, so a string that holds it is shell dependent.
// RU: Декодирует текст между `$'` и `'` так же, как bash (`ansicstr`): именованные последовательности, `\ooo` (не более
// RU: 3 восьмеричных цифр), `\xHH` (не более 2 шестнадцатеричных цифр), `\uHHHH`, `\UHHHHHHHH` и `\cX`. Неизвестная
// RU: последовательность, а также `\x`, `\u`, `\U` без цифр сохраняют обратную косую черту и символ. Декодированный NUL
// RU: заканчивает декодированный текст, как это делает строка C в bash. Шестнадцатеричную форму с фигурными скобками
// RU: `\x{H...}` bash декодирует, а zsh нет, поэтому строка с ней зависит от оболочки.
function decodeAnsiC(body: string): AnsiC {
  let decoded = "";
  let endsAtNul = false;
  let isShellDependent = false;
  let index = 0;
  while (index < body.length) {
    const char = body.charAt(index);
    if (char !== "\\" || index + 1 >= body.length) {
      if (!endsAtNul) {
        decoded += char;
      }
      index += 1;
      continue;
    }
    const kind = body.charAt(index + 1);
    index += 2;
    let piece: string;
    const named = ANSI_C_NAMED[kind];
    if (named !== undefined) {
      piece = named;
    } else if (/^[0-7]$/.test(kind)) {
      const rest = readDigits(body, index, 2, 8);
      index += rest.length;
      piece = byteText(
        Number.parseInt(kind, 8) * 8 ** rest.length + rest.value,
      );
    } else if (kind === "x" && body.charAt(index) === "{") {
      isShellDependent = true;
      piece = "\\x";
    } else if (kind === "x") {
      const digits = readDigits(body, index, 2, 16);
      index += digits.length;
      piece = digits.length === 0 ? "\\x" : byteText(digits.value);
    } else if (kind === "u" || kind === "U") {
      const width = kind === "u" ? 4 : 8;
      const digits = readDigits(body, index, width, 16);
      index += digits.length;
      if (digits.length === 0) {
        piece = `\\${kind}`;
      } else if (digits.value > 0x10ffff) {
        // EN: Bash writes a code point it cannot convert back as an escape.
        // RU: Bash записывает кодовую точку, которую не может преобразовать, обратно как escape-последовательность.
        piece = `\\U${digits.value.toString(16).toUpperCase().padStart(8, "0")}`;
      } else {
        piece = String.fromCodePoint(digits.value);
      }
    } else if (kind === "c" && index < body.length) {
      const target = String.fromCodePoint(body.codePointAt(index) ?? 0);
      index += target.length;
      if (target === "\\" && body.charAt(index) === "\\") {
        index += 1;
      }
      // EN: Bash works on bytes: the first byte becomes the control character, the other bytes stay as they are.
      // RU: Bash работает с байтами: первый байт становится управляющим символом, остальные байты остаются как есть.
      const upper = /^[a-z]$/.test(target) ? target.toUpperCase() : target;
      const [first = 0, ...others] = utf8Bytes(upper);
      piece =
        (target === "?" ? "\x7f" : byteText(first & 0x1f)) +
        others.map(byteText).join("");
    } else {
      piece = `\\${kind}`;
    }
    // EN: The text after a NUL is still read, so that a shell dependent escape there is found too.
    // RU: Текст после NUL все равно читается, чтобы найти и зависящую от оболочки последовательность в нем.
    if (piece.startsWith("\0")) {
      endsAtNul = true;
    }
    if (!endsAtNul) {
      decoded += piece;
    }
  }
  return { text: decoded, endsAtNul, isShellDependent };
}

// EN: Index just after the `"` that closes a double-quoted string whose text starts at `start` (just after the opening
// EN: quote), or -1. As in bash, a backslash skips the next character, and a backtick substitution, `$( )`, `${ }` and `$[ ]`
// EN: inside are skipped as units: their own quotes and parentheses do not end the string.
// RU: Индекс сразу после `"`, закрывающей строку в двойных кавычках, текст которой начинается с `start` (после открывающей
// RU: кавычки), либо -1. Как в bash, обратная косая черта пропускает следующий символ, а обратные кавычки, `$( )`, `${ }` и
// RU: `$[ ]` внутри пропускаются целиком: их кавычки и скобки строку не заканчивают.
function closeDoubleQuote(text: string, start: number): number {
  let index = start;
  while (index < text.length) {
    const char = text[index];
    if (char === "\\") {
      index += 2;
      continue;
    }
    if (char === '"') {
      return index + 1;
    }
    let end = index + 1;
    if (char === "`") {
      end = skipBacktick(text, index);
    } else if (char === "$" && text[index + 1] === "(") {
      end = closeParen(text, index + 2);
    } else if (char === "$" && text[index + 1] === "{") {
      end = closeBrace(text, index + 2);
    } else if (char === "$" && text[index + 1] === "[") {
      end = closeBracket(text, index + 2);
    }
    if (end === -1) {
      return -1;
    }
    index = end;
  }
  return -1;
}

// EN: Index just after the closing `))` of an arithmetic expansion whose text starts at `start` (just after both opening
// EN: parentheses), or -1 when the text is not arithmetic. As in bash, the text is arithmetic only when the `)` that
// EN: closes the second opening parenthesis is directly followed by another `)`; otherwise the parentheses are nested
// EN: subshells or a substitution of a subshell. Quoted strings, backticks and `$( )` are skipped as units.
// RU: Индекс сразу после закрывающих `))` арифметической подстановки, текст которой начинается с `start` (после обеих
// RU: открывающих скобок), либо -1, если текст не арифметический. Как в bash, текст арифметический, только когда `)`,
// RU: закрывающая вторую открывающую скобку, сразу сопровождается ещё одной `)`; иначе это вложенные подоболочки или
// RU: подстановка с подоболочкой. Строки в кавычках, обратные кавычки и `$( )` пропускаются целиком.
function closeArithmetic(text: string, start: number): number {
  let depth = 1;
  let index = start;
  while (index < text.length) {
    const char = text[index];
    if (char === "\\") {
      index += 2;
      continue;
    }
    const dollarQuote = skipDollarQuote(text, index);
    if (dollarQuote !== null) {
      if (dollarQuote === -1) {
        return -1;
      }
      index = dollarQuote;
      continue;
    }
    if (char === "'") {
      const end = text.indexOf(char, index + 1);
      if (end === -1) {
        return -1;
      }
      index = end + 1;
      continue;
    }
    if (char === "`" || char === '"') {
      const end =
        char === "`"
          ? skipBacktick(text, index)
          : closeDoubleQuote(text, index + 1);
      if (end === -1) {
        return -1;
      }
      index = end;
      continue;
    }
    if (char === "$" && text[index + 1] === "(") {
      const end = closeParen(text, index + 2);
      if (end === -1) {
        return -1;
      }
      index = end;
      continue;
    }
    if (char === "(") {
      depth += 1;
    } else if (char === ")") {
      depth -= 1;
      if (depth === 0) {
        return text[index + 1] === ")" ? index + 2 : -1;
      }
    }
    index += 1;
  }
  return -1;
}

// EN: Index just after the `}` that closes a parameter expansion whose text starts at `start` (just after `${`), or -1.
// RU: Индекс сразу после `}`, закрывающей подстановку параметра, текст которой начинается с `start` (после `${`), либо -1.
function closeBrace(text: string, start: number): number {
  let depth = 1;
  let index = start;
  while (index < text.length) {
    const char = text[index];
    if (char === "\\") {
      index += 2;
      continue;
    }
    const dollarQuote = skipDollarQuote(text, index);
    if (dollarQuote !== null) {
      index = dollarQuote === -1 ? text.length : dollarQuote;
      continue;
    }
    if (char === "'" || char === '"') {
      const end = text.indexOf(char, index + 1);
      index = end === -1 ? text.length : end + 1;
      continue;
    }
    if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        return index + 1;
      }
    }
    index += 1;
  }
  return -1;
}

// EN: Index just after the `]` that closes a legacy arithmetic expansion `$[ ]` whose text starts at `start` (just after
// EN: `$[`), or -1.
// RU: Индекс сразу после `]`, закрывающей устаревшую арифметическую подстановку `$[ ]`, текст которой начинается с
// RU: `start` (после `$[`), либо -1.
function closeBracket(text: string, start: number): number {
  let depth = 1;
  let index = start;
  while (index < text.length) {
    const char = text[index];
    if (char === "\\") {
      index += 2;
      continue;
    }
    const dollarQuote = skipDollarQuote(text, index);
    if (dollarQuote !== null) {
      index = dollarQuote === -1 ? text.length : dollarQuote;
      continue;
    }
    if (char === "'" || char === '"') {
      const end = text.indexOf(char, index + 1);
      index = end === -1 ? text.length : end + 1;
      continue;
    }
    if (char === "`") {
      const end = skipBacktick(text, index);
      if (end === -1) {
        return -1;
      }
      index = end;
      continue;
    }
    if (char === "[") {
      depth += 1;
    } else if (char === "]") {
      depth -= 1;
      if (depth === 0) {
        return index + 1;
      }
    }
    index += 1;
  }
  return -1;
}

// EN: Words after which a command, and so an arithmetic command `(( ))`, may start.
// RU: Слова, после которых может начинаться команда, а значит и арифметическая команда `(( ))`.
const COMMAND_INTRODUCERS = new Set([
  "for",
  "do",
  "then",
  "else",
  "elif",
  "if",
  "while",
  "until",
  "time",
  "!",
  "{",
]);

// EN: Whether an arithmetic command `(( ))` can start at `index`: at the start of the text or after a command separator,
// EN: an opening parenthesis or a word that introduces a command (`for ((` included).
// RU: Может ли в позиции `index` начинаться арифметическая команда `(( ))`: в начале текста, после разделителя команд,
// RU: открывающей скобки или слова, вводящего команду (включая `for ((`).
function atCommandStart(text: string, index: number): boolean {
  const before = text.slice(0, index).replace(/[ \t]+$/, "");
  if (before === "" || /[;&|(\n{]$/.test(before)) {
    return true;
  }
  const word = /(?:^|[\s;&|(){}])([^\s;&|(){}]+)$/.exec(before);
  return word !== null && COMMAND_INTRODUCERS.has(word[1] ?? "");
}

// EN: Texts of the command substitutions inside arithmetic text `text[from, to)`, the rest of that text and whether a
// EN: substitution does not close. Bash expands arithmetic text like double-quoted text, so every unescaped `$(` and
// EN: backtick starts a substitution that runs, whatever quote characters precede it. The rest (shifts, `#` bases, `<`
// EN: and `>`, text left after a substitution that does not close) is not command syntax but cannot be told apart from a
// EN: hidden command.
// RU: Тексты подстановок команд внутри арифметического текста `text[from, to)`, остаток этого текста и признак того, что
// RU: подстановка не закрывается. Bash раскрывает арифметический текст как текст в двойных кавычках, поэтому каждая
// RU: неэкранированная `$(` и обратная кавычка начинают выполняемую подстановку, какие бы кавычки им ни предшествовали.
// RU: Остаток (сдвиги, основания через `#`, `<` и `>`, текст после незакрывающейся подстановки) не является синтаксисом
// RU: команд, но неотличим от скрытой команды.
function arithmeticSubstitutions(
  text: string,
  from: number,
  to: number,
): {
  readonly found: string[];
  readonly rest: string;
  readonly hasUnclosed: boolean;
} {
  const found: string[] = [];
  let rest = "";
  let hasUnclosed = false;
  // EN: Start of the text not yet moved to the rest; the substitutions are cut out of it.
  // RU: Начало текста, ещё не перенесённого в остаток; из него вырезаются подстановки.
  let kept = from;
  let index = from;
  while (index < to) {
    const char = text[index];
    if (char === "\\") {
      index += 2;
      continue;
    }
    if (char === "`") {
      const close = text.indexOf("`", index + 1);
      if (close === -1 || close >= to) {
        hasUnclosed = true;
        break;
      }
      found.push(text.slice(index + 1, close));
      rest += text.slice(kept, index);
      kept = close + 1;
      index = kept;
      continue;
    }
    if (char === "$" && text[index + 1] === "(") {
      if (text[index + 2] === "(") {
        const end = closeArithmetic(text, index + 3);
        if (end !== -1 && end <= to) {
          const nested = arithmeticSubstitutions(text, index + 3, end - 2);
          found.push(...nested.found);
          hasUnclosed = hasUnclosed || nested.hasUnclosed;
          rest += `${text.slice(kept, index)} ${nested.rest} `;
          kept = end;
          index = end;
          continue;
        }
      }
      const close = closeParen(text, index + 2);
      if (close === -1 || close > to) {
        hasUnclosed = true;
        break;
      }
      found.push(text.slice(index + 2, close - 1));
      rest += text.slice(kept, index);
      kept = close;
      index = close;
      continue;
    }
    index += 1;
  }
  return { found, rest: rest + text.slice(kept, to), hasUnclosed };
}

// EN: Base-N constants of arithmetic (`16#gh`, `36#git`): digits after `#` are not words.
// RU: Константы с основанием в арифметике (`16#gh`, `36#git`): символы после `#` не являются словами.
const BASE_CONSTANT = /(?<![A-Za-z0-9_])[0-9]{1,2}#[A-Za-z0-9@_]*/g;

// EN: A `git`, `gh` or `glab` word: the names whose invocation the git rules judge.
// RU: Слово `git`, `gh` или `glab`: имена, вызовы которых оценивают правила git.
const GIT_WORD = /(?:^|[^A-Za-z0-9_])(?:git|gh|glab)(?![A-Za-z0-9_])/;

// EN: Whether the text holds a `git` or `gh` word as the shell reads it: backslash-newline pairs (line continuation)
// EN: are deleted first, then quotes and backslashes are removed, so `g"i"t`, `g\it` and `g\<newline>it` count as `git`.
// EN: Only backslash-newline is a continuation; the optional CR before the newline is deleted as well as a deliberate
// EN: fail-closed choice, so backslash + CR LF is not claimed to be a continuation.
// RU: Содержит ли текст слово `git` или `gh` в том виде, как его читает оболочка: сначала удаляются пары
// RU: обратная косая черта + перевод строки (продолжение строки), затем убираются кавычки и обратные косые черты,
// RU: поэтому `g"i"t`, `g\it` и `g\<перевод строки>it` считаются `git`. Продолжением строки является только
// RU: обратная косая черта + перевод строки; необязательный CR перед переводом строки удаляется тоже как осознанный
// RU: выбор в пользу отказа, поэтому обратная косая черта + CR LF продолжением строки не названа.
const hasGitWord = (text: string): boolean =>
  GIT_WORD.test(text.replace(/\\\r?\n/g, "").replace(/['"\\]/g, ""));

// EN: Index just after the parenthesis that closes a `$(`; the text from `start` is inside the substitution. Heredoc
// EN: bodies announced inside it are skipped as a whole, so quotes and parentheses in a body do not count.
// RU: Индекс сразу после скобки, закрывающей `$(`; текст с позиции `start` находится внутри подстановки. Тела heredoc,
// RU: объявленные внутри, пропускаются целиком, поэтому кавычки и скобки в теле не учитываются.
function closeParen(text: string, start: number): number {
  if (text[start] === "(") {
    const arithmetic = closeArithmetic(text, start + 1);
    if (arithmetic !== -1) {
      return arithmetic;
    }
  }
  let depth = 1;
  let index = start;
  const heredocs: { delimiter: string; stripTabs: boolean }[] = [];
  while (index < text.length) {
    const char = text[index];
    if (char === "\\") {
      index += 2;
      continue;
    }
    const dollarQuote = skipDollarQuote(text, index);
    if (dollarQuote !== null) {
      index = dollarQuote === -1 ? text.length : dollarQuote;
      continue;
    }
    if (char === "'") {
      const end = text.indexOf("'", index + 1);
      index = end === -1 ? text.length : end + 1;
      continue;
    }
    if (char === '"') {
      const end = closeDoubleQuote(text, index + 1);
      index = end === -1 ? text.length : end;
      continue;
    }
    // EN: Arithmetic and parameter expansions are not command context: `<<` there is a shift or pattern text.
    // RU: Арифметическая подстановка и подстановка параметра не являются контекстом команды: `<<` там это сдвиг или текст шаблона.
    if (char === "$" && text.startsWith("((", index + 1)) {
      const end = closeArithmetic(text, index + 3);
      if (end !== -1) {
        index = end;
        continue;
      }
    }
    if (char === "$" && text[index + 1] === "{") {
      const end = closeBrace(text, index + 2);
      if (end !== -1) {
        index = end;
        continue;
      }
    }
    if (char === "$" && text[index + 1] === "[") {
      const end = closeBracket(text, index + 2);
      if (end !== -1) {
        index = end;
        continue;
      }
    }
    // EN: An arithmetic command `(( ))` (also the header of `for (( ))`) is arithmetic text, not command context.
    // RU: Арифметическая команда `(( ))` (в том числе заголовок `for (( ))`) является арифметическим текстом, а не командой.
    if (
      char === "(" &&
      text[index + 1] === "(" &&
      atCommandStart(text, index)
    ) {
      const end = closeArithmetic(text, index + 2);
      if (end !== -1) {
        index = end;
        continue;
      }
    }
    // EN: A here-string `<<<` has no body; it is skipped as a whole.
    // RU: Here-string `<<<` не имеет тела; оператор пропускается целиком.
    if (char === "<" && text.startsWith("<<<", index)) {
      index += 3;
      continue;
    }
    if (char === "<" && text[index + 1] === "<") {
      HEREDOC_OPERATOR.lastIndex = index;
      const operator = HEREDOC_OPERATOR.exec(text);
      if (operator !== null) {
        heredocs.push({
          delimiter: operator[2] ?? operator[3] ?? operator[4] ?? "",
          stripTabs: operator[1] === "-",
        });
        index += operator[0].length;
        continue;
      }
    }
    if (char === "\n" && heredocs.length > 0) {
      index += 1;
      for (const heredoc of heredocs.splice(0)) {
        while (index < text.length) {
          let lineEnd = text.indexOf("\n", index);
          if (lineEnd === -1) {
            lineEnd = text.length;
          }
          const raw = text.slice(index, lineEnd);
          index = Math.min(lineEnd + 1, text.length);
          if (
            (heredoc.stripTabs ? raw.replace(/^\t+/, "") : raw) ===
            heredoc.delimiter
          ) {
            break;
          }
        }
      }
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
  const commands: Built[] = [];
  let substitutions: string[] = [];
  const isolated = new Set<number>();
  let level: Level = {
    parent: null,
    frame: 0,
    group: false,
    afterPipe: false,
    lastFrame: null,
    listFrames: [],
    listCommands: [],
    all: [],
  };
  let unparsable = false;
  let isAmbiguous = false;
  let assignments: string[] = [];
  let words: string[] = [];
  let redirects: Redirect[] = [];
  let pending: Pending | null = null;
  const heredocs: Heredoc[] = [];
  // EN: Nesting depth of `${ }` parameter expansions at the current position.
  // RU: Глубина вложенности подстановок параметров `${ }` в текущей позиции.
  let braceDepth = 0;
  let buffer = "";
  let inWord = false;
  // EN: The word consists only of unquoted digits so far: a descriptor prefix if `>` or `<` follows at once.
  // RU: Слово пока состоит только из цифр без кавычек: префикс дескриптора, если сразу идет `>` или `<`.
  let digitsOnly = true;
  // EN: The word starts with a quoted or escaped `~`: the shell does not expand it to the home directory.
  // RU: Слово начинается с `~` в кавычках или с экранированием: оболочка не раскрывает его в домашний каталог.
  let literalTilde = false;
  // EN: Index of the last unquoted `$` read as plain text that is not the second `$` of a `$$` pair, or -2. A `$` right
  // EN: after it completes the `$$` parameter, so a quote after that `$` is a plain quote, not ANSI-C quoting.
  // RU: Индекс последнего `$` без кавычек, прочитанного как простой текст и не являющегося вторым `$` пары `$$`, либо -2.
  // RU: `$` сразу после него завершает параметр `$$`, поэтому кавычка после этого `$` - простая кавычка, а не ANSI-C.
  let plainDollar = -2;
  // EN: Length of the word text just after the first ANSI-C quoted segment of the word that a decoded NUL ended, or -1.
  // EN: Bash drops only the rest of that segment, zsh ends the whole word at the NUL, so text read after it makes the
  // EN: word shell dependent.
  // RU: Длина текста слова сразу после первого сегмента слова в кавычках ANSI-C, который закончил декодированный NUL,
  // RU: либо -1. Bash отбрасывает только остаток этого сегмента, zsh заканчивает все слово на NUL, поэтому текст,
  // RU: прочитанный после него, делает слово зависящим от оболочки.
  let nulEnd = -1;
  let index = 0;

  const endWord = (): void => {
    if (!inWord) {
      return;
    }
    const value = buffer;
    const literal = literalTilde && value.startsWith("~");
    if (nulEnd !== -1 && value.length > nulEnd) {
      unparsable = true;
    }
    nulEnd = -1;
    buffer = "";
    inWord = false;
    digitsOnly = true;
    literalTilde = false;
    if (pending !== null) {
      // EN: A literal `~` target is a name relative to the current directory, so it is written as `./~...`.
      // RU: Цель с буквальным `~` - имя относительно текущего каталога, поэтому она записывается как `./~...`.
      redirects.push({
        op: pending.op,
        target: literal ? `./${value}` : value,
      });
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

  // EN: Opens a group or a subshell; a subshell, and a group that follows a pipe, runs in its own scope.
  // RU: Открывает группу или подоболочку; подоболочка и группа после конвейера выполняются в собственной области.
  const openLevel = (subshell: boolean): void => {
    const frame = newFrame();
    if (subshell || level.afterPipe) {
      isolated.add(frame);
    }
    level.afterPipe = false;
    level = {
      parent: level,
      frame,
      group: !subshell,
      afterPipe: false,
      lastFrame: null,
      listFrames: [],
      listCommands: [],
      all: [],
    };
  };

  const closeLevel = (subshell: boolean): void => {
    const closed = level;
    if (closed.parent === null || closed.group === subshell) {
      return;
    }
    level = closed.parent;
    level.lastFrame = closed.frame;
    level.listFrames.push(closed.frame);
    level.listCommands.push(...closed.all);
    level.all.push(...closed.all);
  };

  const breakList = (): void => {
    level.listFrames = [];
    level.listCommands = [];
    level.lastFrame = null;
  };

  const endCommand = (): void => {
    endWord();
    pending = null;
    while (words.length > 0 && RESERVED.has(words[0] ?? "")) {
      if (words[0] === "{") {
        openLevel(false);
      } else if (words[0] === "}") {
        closeLevel(false);
      }
      words = words.slice(1);
    }
    if (assignments.length > 0 || words.length > 0 || redirects.length > 0) {
      const own = newFrame();
      if (level.afterPipe) {
        isolated.add(own);
      }
      const frames: number[] = [];
      for (let at: Level | null = level; at !== null; at = at.parent) {
        if (at.parent !== null) {
          frames.unshift(at.frame);
        }
      }
      frames.push(own);
      const built: Built = {
        assignments,
        words,
        redirects,
        background: false,
        frames,
        subs: substitutions,
      };
      substitutions = [];
      commands.push(built);
      level.afterPipe = false;
      level.lastFrame = own;
      level.listFrames.push(own);
      level.listCommands.push(built);
      level.all.push(built);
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

  // EN: Registers the substitutions found in the arithmetic text `text[from, to)`.
  // RU: Регистрирует подстановки, найденные в арифметическом тексте `text[from, to)`.
  const arithmetic = (from: number, to: number): void => {
    const { found, rest, hasUnclosed } = arithmeticSubstitutions(
      text,
      from,
      to,
    );
    substitutions.push(...found);
    if (hasUnclosed) {
      unparsable = true;
    }
    if (hasGitWord(rest.replace(BASE_CONSTANT, " "))) {
      isAmbiguous = true;
    }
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
        if (buffer === "" && next === "~") {
          literalTilde = true;
        }
        append(next, false);
      }
      index += 2;
      continue;
    }
    if (char === "'") {
      if (buffer === "" && next === "~") {
        literalTilde = true;
      }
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
      if (buffer === "" && next === "~") {
        literalTilde = true;
      }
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
        if (inner === "$" && text.startsWith("((", index + 1)) {
          const end = closeArithmetic(text, index + 3);
          if (end !== -1) {
            arithmetic(index + 3, end - 2);
            buffer += text.slice(index, end);
            index = end;
            continue;
          }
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
    // EN: ANSI-C quoting `$'...'`: bash decodes the escapes before the word reaches the program, so the word holds the
    // EN: decoded text. A string that does not close, and a string whose decoding depends on the shell, make the line
    // EN: unparsable.
    // RU: Кавычки ANSI-C `$'...'`: bash декодирует escape-последовательности до того, как слово попадет в программу,
    // RU: поэтому слово содержит декодированный текст. Незакрывающаяся строка и строка, декодирование которой зависит от
    // RU: оболочки, делают строку команды неразбираемой.
    if (char === "$" && next === "'" && plainDollar !== index - 1) {
      if (!inWord) {
        inWord = true;
      }
      digitsOnly = false;
      const end = closeAnsiC(text, index + 2);
      if (end === -1) {
        unparsable = true;
        buffer += text.slice(index + 2);
        index = text.length;
        break;
      }
      const decoded = decodeAnsiC(text.slice(index + 2, end - 1));
      if (decoded.isShellDependent) {
        unparsable = true;
      }
      if (buffer === "" && decoded.text.startsWith("~")) {
        literalTilde = true;
      }
      buffer += decoded.text;
      if (decoded.endsAtNul && nulEnd === -1) {
        nulEnd = buffer.length;
      }
      index = end;
      continue;
    }
    if (char === "$" && next === "{") {
      braceDepth += 1;
      append("${", true);
      index += 2;
      continue;
    }
    if (char === "}" && braceDepth > 0) {
      braceDepth -= 1;
    }
    if (braceDepth > 0 && (char === "<" || char === ">")) {
      // EN: Inside `${ }` the characters are pattern text, not redirection operators.
      // RU: Внутри `${ }` символы являются текстом шаблона, а не операторами перенаправления.
      append(char, true);
      index += 1;
      continue;
    }
    // EN: Arithmetic text is not command context: `<<` is a shift and `#` is no comment there; only the command
    // EN: substitutions inside it run as commands.
    // RU: Арифметический текст не является контекстом команды: `<<` там сдвиг, а `#` не комментарий; как команды
    // RU: выполняются только подстановки команд внутри него.
    if (char === "$" && text.startsWith("((", index + 1)) {
      const end = closeArithmetic(text, index + 3);
      if (end !== -1) {
        arithmetic(index + 3, end - 2);
        for (const piece of text.slice(index, end)) {
          append(piece, false);
        }
        index = end;
        continue;
      }
    }
    if (char === "$" && next === "[") {
      const end = closeBracket(text, index + 2);
      if (end !== -1) {
        arithmetic(index + 2, end - 1);
        for (const piece of text.slice(index, end)) {
          append(piece, false);
        }
        index = end;
        continue;
      }
    }
    if (
      char === "(" &&
      next === "(" &&
      pending === null &&
      !inWord &&
      assignments.length === 0 &&
      words.every((word) => word === "for" || RESERVED.has(word))
    ) {
      const end = closeArithmetic(text, index + 2);
      if (end !== -1) {
        arithmetic(index + 2, end - 2);
        index = end;
        continue;
      }
    }
    if (char === "$" && next === "(") {
      const close = closeParen(text, index + 2);
      if (close === -1) {
        unparsable = true;
        substitution(index + 2, text.length);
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
        substitution(index + 1, text.length);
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
      // EN: A `${` still open at a newline: whether the lines below are comments or commands is not decidable.
      // RU: `${`, все еще открытая на переводе строки: нельзя решить, комментарии ли строки ниже или команды.
      if (braceDepth > 0 && hasGitWord(text)) {
        isAmbiguous = true;
      }
      braceDepth = 0;
      endCommand();
      breakList();
      index += 1;
      skipHeredocs();
      continue;
    }
    // EN: Bash recognises a comment only where a command word could start, not inside `${ }`.
    // RU: Bash распознает комментарий только там, где может начаться слово команды, но не внутри `${ }`.
    if (char === "#" && !inWord && braceDepth === 0) {
      const end = text.indexOf("\n", index);
      index = end === -1 ? text.length : end;
      continue;
    }
    if (char === ";") {
      endCommand();
      breakList();
      index += 1;
      continue;
    }
    if (char === "(" || char === ")") {
      endCommand();
      if (char === "(") {
        openLevel(true);
      } else {
        closeLevel(true);
      }
      index += 1;
      continue;
    }
    if (char === "|") {
      endCommand();
      if (next === "|") {
        index += 2;
        continue;
      }
      // EN: A pipeline element runs in a subshell: the element before the pipe and the one after it.
      // RU: Элемент конвейера выполняется в подоболочке: элемент перед `|` и элемент после него.
      if (level.lastFrame !== null) {
        isolated.add(level.lastFrame);
      }
      level.lastFrame = null;
      level.afterPipe = true;
      index += next === "&" ? 2 : 1;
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
      if (next === "&") {
        index += 2;
        continue;
      }
      // EN: A single `&` runs the whole list in the background in one subshell: the commands of the list share a scope,
      // EN: so a `cd` of the list moves the later commands of the same list and ends with the list.
      // RU: Одиночный `&` запускает весь список в фоне в одной подоболочке: команды списка делят одну область, поэтому
      // RU: `cd` списка влияет на последующие команды этого же списка и заканчивается вместе с ним.
      if (level.listCommands.length > 0) {
        const shared = newFrame();
        isolated.add(shared);
        let enclosing = 0;
        for (let at: Level | null = level; at.parent !== null; at = at.parent) {
          enclosing += 1;
        }
        for (const command of level.listCommands) {
          command.frames.splice(enclosing, 0, shared);
          command.background = true;
        }
      }
      breakList();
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
      } else if (next === ">") {
        op = "<>";
      }
      pending = {
        op: `${prefix}${op}`,
        heredoc: op === "<<" || op === "<<-",
        stripTabs: op === "<<-",
      };
      index += op.length;
      continue;
    }
    if (char === "$") {
      plainDollar = plainDollar === index - 1 ? -2 : index;
    }
    append(char, true);
    index += 1;
  }
  endCommand();
  // EN: A subshell `(` that never closes is not valid input (also an arithmetic command `((` without its `))`).
  // RU: Подоболочка `(`, которая не закрывается, не является корректным вводом (в том числе арифметическая команда `((` без `))`).
  for (let at: Level | null = level; at !== null; at = at.parent) {
    if (at.parent !== null && !at.group) {
      unparsable = true;
    }
  }
  return {
    commands,
    orphans: substitutions,
    isolated,
    unparsable,
    isAmbiguous,
  };
}

// EN: Result of reading a shell invocation: the inner string, an invocation whose options cannot be read, or no wrapper.
// RU: Результат разбора вызова оболочки: внутренняя строка, вызов с нечитаемыми опциями или не обертка.
type Wrapper = { readonly inner: string } | "opaque" | null;

// EN: Long options of bash that take a value in the next word.
// RU: Длинные опции bash, которым нужно значение в следующем слове.
const LONG_WITH_VALUE = new Set(["--rcfile", "--init-file"]);
const LONG_FLAGS = new Set([
  "--debugger",
  "--dump-po-strings",
  "--dump-strings",
  "--help",
  "--login",
  "--noediting",
  "--noprofile",
  "--norc",
  "--posix",
  "--pretty-print",
  "--restricted",
  "--verbose",
  "--version",
]);

// EN: `bash [options] -c <string>` / `eval <args>`. Options before `-c` are skipped, including those that take a value
// EN: (`-o name`, `-O name`, `--rcfile file`); an unknown long option makes the wrapper opaque. A script invocation is no wrapper.
// RU: `bash [опции] -c <строка>` / `eval <аргументы>`. Опции перед `-c` пропускаются, включая опции со значением
// RU: (`-o имя`, `-O имя`, `--rcfile файл`); неизвестная длинная опция делает обертку непрозрачной. Запуск скрипта не обертка.
function wrapperOf(words: readonly string[]): Wrapper {
  const name = baseName(words[0] ?? "");
  if (name === "eval") {
    return words.length > 1 ? { inner: words.slice(1).join(" ") } : null;
  }
  if (!SHELLS.has(name)) {
    return null;
  }
  let hasC = false;
  let position = 1;
  while (position < words.length) {
    const word = words[position] ?? "";
    if (word === "--") {
      position += 1;
      break;
    }
    if (word.startsWith("--")) {
      if (LONG_WITH_VALUE.has(word)) {
        position += 2;
      } else if (LONG_FLAGS.has(word)) {
        position += 1;
      } else {
        return "opaque";
      }
      continue;
    }
    if (!/^[-+][A-Za-z]+$/.test(word)) {
      break;
    }
    position += 1;
    for (let at = 1; at < word.length; at += 1) {
      const letter = word.charAt(at);
      if (letter === "o" || letter === "O") {
        // EN: The rest of the cluster, else the next word, is the option value. RU: Остаток кластера, иначе следующее слово - значение.
        if (at === word.length - 1) {
          position += 1;
        }
        break;
      }
      if (letter === "c" && word.startsWith("-")) {
        hasC = true;
      }
    }
  }
  if (!hasC) {
    return null;
  }
  const inner = words[position];
  return inner === undefined ? null : { inner };
}

// EN: Copy of the nested commands placed in a new scope inside the frames of the command that holds them.
// RU: Копия вложенных команд, помещенных в новую область внутри областей содержащей их команды.
function nestedIn(
  outer: SimpleCommand,
  nested: readonly SimpleCommand[],
  scoped: boolean,
): SimpleCommand[] {
  const frames = [...(outer.frames ?? []), ...(scoped ? [newFrame()] : [])];
  return nested.map((command) => {
    const merged = [...frames, ...(command.frames ?? [])];
    return {
      ...command,
      ...(merged.length > 0 ? { frames: merged } : {}),
      ...(outer.background === true ? { background: true } : {}),
    };
  });
}

function parseAt(
  text: string,
  depth: number,
  ordered: boolean,
): ParsedCommandLine {
  const scanned = scan(text);
  let unparsable = scanned.unparsable;
  let isAmbiguous = scanned.isAmbiguous;
  const commands: SimpleCommand[] = [];
  // EN: Commands of substitutions that follow the main commands when the order of execution is not requested.
  // RU: Команды подстановок, идущие после основных команд, если порядок выполнения не запрошен.
  const later: SimpleCommand[] = [];
  const expand = (inner: string, outer: SimpleCommand): void => {
    const nested = parseAt(inner, depth + 1, ordered);
    unparsable = unparsable || nested.unparsable;
    isAmbiguous = isAmbiguous || nested.isAmbiguous === true;
    (ordered ? commands : later).push(
      ...nestedIn(outer, nested.commands, true),
    );
  };
  for (const built of scanned.commands) {
    const frames = built.frames.filter((id) => scanned.isolated.has(id));
    const command: SimpleCommand = {
      assignments: built.assignments,
      words: built.words,
      redirects: built.redirects,
      opaque: false,
      ...(built.background ? { background: true } : {}),
      ...(frames.length > 0 ? { frames } : {}),
    };
    // EN: The commands of a substitution run before the command that holds it.
    // RU: Команды подстановки выполняются раньше команды, которая ее содержит.
    if (depth < MAX_DEPTH) {
      for (const inner of built.subs) {
        expand(inner, command);
      }
    }
    const wrapper = wrapperOf(command.words);
    if (wrapper === null) {
      commands.push(command);
      continue;
    }
    if (wrapper === "opaque" || depth >= 1) {
      commands.push({ ...command, opaque: true });
      continue;
    }
    const unwrapped = parseAt(wrapper.inner, depth + 1, ordered);
    unparsable = unparsable || unwrapped.unparsable;
    isAmbiguous = isAmbiguous || unwrapped.isAmbiguous === true;
    // EN: `eval` runs in the current shell; a shell wrapper runs in a child process with its own working directory.
    // RU: `eval` выполняется в текущей оболочке; обертка оболочки выполняется в дочернем процессе со своим каталогом.
    commands.push(
      ...nestedIn(
        command,
        unwrapped.commands,
        baseName(command.words[0] ?? "") !== "eval",
      ),
    );
    if (command.redirects.length > 0 || command.assignments.length > 0) {
      commands.push({
        ...command,
        words: [],
        opaque: false,
      });
    }
  }
  commands.push(...later);
  if (depth < MAX_DEPTH) {
    for (const inner of scanned.orphans) {
      const nested = parseAt(inner, depth + 1, ordered);
      unparsable = unparsable || nested.unparsable;
      isAmbiguous = isAmbiguous || nested.isAmbiguous === true;
      commands.push(...nested.commands);
    }
  }
  return { commands, unparsable, ...(isAmbiguous ? { isAmbiguous } : {}) };
}

/**
 * EN: Parses a command line into simple commands. Never throws: unbalanced quotes set `unparsable`.
 * RU: Разбирает командную строку на простые команды. Не бросает исключений: незакрытые кавычки выставляют `unparsable`.
 */
export function parseCommandLine(text: string): ParsedCommandLine {
  return parseAt(text, 0, false);
}

/**
 * EN: Like `parseCommandLine`, but the commands of a command substitution stand before the command that holds it, the
 * EN: order in which the shell runs them.
 * RU: Как `parseCommandLine`, но команды подстановки команд стоят перед содержащей их командой - в порядке, в котором
 * RU: их выполняет оболочка.
 */
export function parseCommandLineOrdered(text: string): ParsedCommandLine {
  return parseAt(text, 0, true);
}
