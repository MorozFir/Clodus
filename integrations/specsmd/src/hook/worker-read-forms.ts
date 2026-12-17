// EN: Structural check of the read-only search commands of the worker profile whose allow rules are program prefixes
// EN: (`sed -n`, `git grep`): a call is read-only only when every option is a known read option and, for `sed`, every
// EN: script command only prints. Anything else (a write or execute command, an in-place or script-file option in any
// EN: spelling, a pager option of `git grep`, an option the check does not know) is a problem, so the call is denied.
// RU: Структурная проверка команд поиска только для чтения из профиля рабочего, чьи правила allow - префиксы программ
// RU: (`sed -n`, `git grep`): вызов только читает, если каждая опция - известная опция чтения, а для `sed` каждая команда
// RU: скрипта только печатает. Все остальное (команда записи или выполнения, опция правки на месте или файла скрипта в
// RU: любом написании, опция пейджера `git grep`, неизвестная проверке опция) - проблема, и вызов запрещается.

// EN: Long options of `sed` (GNU), used to resolve an abbreviation; the read ones are listed in `SED_READ_LONG`.
// RU: Длинные опции `sed` (GNU) для разрешения сокращений; опции чтения перечислены в `SED_READ_LONG`.
const SED_LONG = [
  "quiet",
  "silent",
  "expression",
  "file",
  "in-place",
  "line-length",
  "null-data",
  "zero-terminated",
  "regexp-extended",
  "separate",
  "sandbox",
  "unbuffered",
  "posix",
  "debug",
  "follow-symlinks",
  "binary",
  "help",
  "version",
] as const;

// EN: Long options of `sed` that only change how input is read or printed; `expression` and `line-length` take a value.
// RU: Длинные опции `sed`, меняющие только чтение и печать; `expression` и `line-length` принимают значение.
const SED_READ_LONG = new Set([
  "quiet",
  "silent",
  "expression",
  "line-length",
  "null-data",
  "zero-terminated",
  "regexp-extended",
  "separate",
  "sandbox",
  "unbuffered",
  "posix",
  "debug",
]);

// EN: Short flags of `sed` without a value that only change reading or printing.
// RU: Короткие флаги `sed` без значения, меняющие только чтение и печать.
const SED_READ_FLAGS = new Set(["n", "E", "r", "z", "u", "s"]);

// EN: Script commands of `sed` that only print, move between lines or use the hold space.
// RU: Команды скрипта `sed`, которые только печатают, переходят между строками или используют буфер хранения.
const SED_PRINT_COMMANDS = new Set([
  "p",
  "P",
  "=",
  "l",
  "n",
  "N",
  "d",
  "D",
  "q",
  "Q",
  "z",
  "x",
  "h",
  "H",
  "g",
  "G",
  "F",
]);

// EN: Long option name a `--prefix` stands for: the exact name, else the only option it abbreviates, else `null`.
// RU: Длинная опция, которую обозначает `--prefix`: точное имя, иначе единственная сокращаемая опция, иначе `null`.
function longOption(prefix: string, names: readonly string[]): string | null {
  if (names.includes(prefix)) {
    return prefix;
  }
  const matches = names.filter((name) => name.startsWith(prefix));
  return matches.length === 1 ? (matches[0] ?? null) : null;
}

// EN: Index after a delimited part of `text` that starts after the delimiter at `start`; -1 when it is not closed.
// RU: Индекс после части `text`, ограниченной разделителем, начиная после разделителя в `start`; -1, если она не закрыта.
function skipDelimited(text: string, start: number, delimiter: string): number {
  let at = start;
  while (at < text.length) {
    const char = text[at];
    if (char === "\\") {
      at += 2;
      continue;
    }
    if (char === "\n") {
      return -1;
    }
    if (char === delimiter) {
      return at + 1;
    }
    at += 1;
  }
  return -1;
}

// EN: Index after one address (`N`, `$`, `/re/`, `\cREc`, `N~M`, `+N`, `~N`) at `start`, or `start` when none.
// RU: Индекс после одного адреса (`N`, `$`, `/re/`, `\cREc`, `N~M`, `+N`, `~N`) в `start` или `start`, если адреса нет.
function skipAddress(script: string, start: number): number {
  let at = start;
  const char = script[at];
  if (char === "$") {
    return at + 1;
  }
  if (char === "/") {
    const end = skipDelimited(script, at + 1, "/");
    return end === -1 ? -1 : skipRegexFlags(script, end);
  }
  if (char === "\\") {
    const delimiter = script[at + 1];
    if (delimiter === undefined) {
      return -1;
    }
    const end = skipDelimited(script, at + 2, delimiter);
    return end === -1 ? -1 : skipRegexFlags(script, end);
  }
  if (char === "+" || char === "~") {
    at += 1;
  }
  const digits = /^[0-9]*/.exec(script.slice(at))?.[0] ?? "";
  at += digits.length;
  if (digits !== "" && script[at] === "~") {
    at += 1;
    at += (/^[0-9]*/.exec(script.slice(at))?.[0] ?? "").length;
  }
  return at;
}

const skipRegexFlags = (script: string, at: number): number => {
  let index = at;
  while (script[index] === "I" || script[index] === "M") {
    index += 1;
  }
  return index;
};

// EN: Space characters of GNU sed (`isspace`): blank, tab, newline, carriage return, vertical tab and form feed.
// RU: Пробельные символы GNU sed (`isspace`): пробел, табуляция, перевод строки, возврат каретки, вертикальная
// RU: табуляция и перевод страницы.
const SED_SPACES = " \t\n\r\v\f";

// EN: Index of the first character at or after `at` that is not a blank or a tab (GNU sed `in_nonblank`).
// RU: Индекс первого символа не раньше `at`, который не является пробелом или табуляцией (`in_nonblank` в GNU sed).
const skipBlanks = (script: string, at: number): number => {
  let index = at;
  while (script[index] === " " || script[index] === "\t") {
    index += 1;
  }
  return index;
};

// EN: Index of the first character at or after `at` that is not a space character of GNU sed; GNU sed skips all of
// EN: them between two commands, so a carriage return, vertical tab or form feed separates commands like a newline.
// RU: Индекс первого символа не раньше `at`, который не является пробельным символом GNU sed; GNU sed пропускает их все
// RU: между двумя командами, поэтому возврат каретки, вертикальная табуляция и перевод страницы разделяют команды, как
// RU: перевод строки.
const skipSpaces = (script: string, at: number): number => {
  let index = at;
  while (index < script.length && SED_SPACES.includes(script.charAt(index))) {
    index += 1;
  }
  return index;
};

// EN: Index of the end of the current command: the next `;`, newline or `}` (exclusive), or the end of the script.
// RU: Индекс конца текущей команды: следующие `;`, перевод строки или `}` (не включая) или конец скрипта.
function commandEnd(script: string, at: number): number {
  const rest = script.slice(at).search(/[;\n}]/);
  return rest === -1 ? script.length : at + rest;
}

// EN: Characters that end a label under each reading of a label end; blanks and tabs before the label are skipped in
// EN: every reading. The first reading gives the earliest end: any space character of GNU sed, `;` or `}` (a `}` right
// EN: after the label closes a block). The second is the GNU end: any space character or `;`, so a `}` belongs to the
// EN: label. The last two are the older readings that stop only at a blank, tab, `;` or newline, with and without `}`:
// EN: under them a label takes a carriage return, vertical tab or form feed and the text after it, so a command hidden
// EN: there by the GNU reading is still checked.
// RU: Символы, которые заканчивают метку при каждом прочтении конца метки; пробелы и табуляции перед меткой
// RU: пропускаются при каждом прочтении. Первое прочтение дает самый ранний конец: любой пробельный символ GNU sed, `;`
// RU: или `}` (`}` сразу после метки закрывает блок). Второе - конец по GNU: любой пробельный символ или `;`, поэтому
// RU: `}` входит в метку. Последние два - старые прочтения, останавливающиеся только на пробеле, табуляции, `;` или
// RU: переводе строки, с `}` и без нее: при них метка забирает возврат каретки, вертикальную табуляцию или перевод
// RU: страницы и текст после них, поэтому команда, скрытая там прочтением GNU, все равно проверяется.
const LABEL_STOPS = [
  `${SED_SPACES};}`,
  `${SED_SPACES};`,
  " \t\n;}",
  " \t\n;",
] as const;

// EN: For every offset of `script`, the first offset at or after it whose character is in `stops`, or the length of the
// EN: script; built once in linear time.
// RU: Для каждого смещения `script` первое смещение не раньше него, чей символ входит в `stops`, или длина скрипта;
// RU: строится один раз за линейное время.
function nextStopTable(script: string, stops: string): Int32Array {
  const table = new Int32Array(script.length + 1);
  table[script.length] = script.length;
  for (let index = script.length - 1; index >= 0; index -= 1) {
    table[index] = stops.includes(script.charAt(index))
      ? index
      : (table[index + 1] ?? script.length);
  }
  return table;
}

// EN: Lookups of a `sed` script shared by all its readings, so a tail read from many starts is scanned once: the end of
// EN: a line and the end of a label under each reading of `LABEL_STOPS`. Tables are built on first use.
// RU: Поиски в скрипте `sed`, общие для всех его прочтений, чтобы хвост, читаемый от многих начал, просматривался один
// RU: раз: конец строки и конец метки при каждом прочтении из `LABEL_STOPS`. Таблицы строятся при первом использовании.
class ScriptIndex {
  private newlines: Int32Array | null = null;
  private readonly labelStops: (Int32Array | undefined)[] = [];

  constructor(readonly script: string) {}

  // EN: Index after the line that contains `at` (after its newline), or the length of the script.
  // RU: Индекс после строки, содержащей `at` (после ее перевода строки), или длина скрипта.
  lineEnd(at: number): number {
    this.newlines ??= nextStopTable(this.script, "\n");
    const end = this.newlines[at] ?? this.script.length;
    return end === this.script.length ? end : end + 1;
  }

  // EN: Ends of the label of a label command whose letter ends before `at`, one for each reading of `LABEL_STOPS` and
  // EN: in its order, so the first one is the earliest: blanks and tabs are skipped, then the label runs up to the
  // EN: first stop character of the reading (the end is the index of that character, or the length of the script).
  // RU: Концы метки команды метки, чья буква заканчивается перед `at`, по одному на каждое прочтение из `LABEL_STOPS` и
  // RU: в его порядке, поэтому первый - самый ранний: пробелы и табуляции пропускаются, затем метка идет до первого
  // RU: символа остановки прочтения (конец - индекс этого символа или длина скрипта).
  labelEnds(at: number): number[] {
    const start = skipBlanks(this.script, at);
    return LABEL_STOPS.map((stops, reading) => {
      let table = this.labelStops[reading];
      if (table === undefined) {
        table = nextStopTable(this.script, stops);
        this.labelStops[reading] = table;
      }
      return table[start] ?? this.script.length;
    });
  }
}

/**
 * EN: Problem of a `sed` script, or `null` when every command only prints: `e`, `w`, `W`, an `s` command with the flag
 * EN: `w` or `e`, an unknown command and a script that cannot be read are problems. A label or branch command ends at
 * EN: its label, so the commands after it are checked as well, under every reading of where the label ends
 * EN: (`LABEL_STOPS`): the earliest end (at any space character of GNU sed, `;` or `}`), the GNU end (at any space
 * EN: character or `;`) and the older ends at a blank, tab, `;` or newline only, with and without `}`. For `b}a;w f`
 * EN: the earliest reading makes `a;w f` a text command, while GNU sed runs `w f`; for `bx\ra;w f` GNU sed reads
 * EN: `a;w f` as text, while the older reading takes `x\ra` as the label and runs `w f`; so the script is checked from
 * EN: every distinct end. Carriage return, vertical tab and form feed separate commands like a newline, so
 * EN: `bx\rwout` is a problem and `:x\rp` is not. Each start offset is checked once (a reading that reaches an offset
 * EN: already checked stops there, its result is already known) and line and label ends are looked up in shared
 * EN: tables, so a script of many labels is scanned in linear time.
 * RU: Проблема скрипта `sed` или `null`, если каждая команда только печатает: `e`, `w`, `W`, команда `s` с флагом `w`
 * RU: или `e`, неизвестная команда и нечитаемый скрипт - проблемы. Команда метки или перехода заканчивается на своей
 * RU: метке, поэтому команды после нее тоже проверяются при любом прочтении конца метки (`LABEL_STOPS`): самый ранний
 * RU: конец (на любом пробельном символе GNU sed, `;` или `}`), конец по GNU (на любом пробельном символе или `;`) и
 * RU: старые концы только на пробеле, табуляции, `;` или переводе строки, с `}` и без нее. Для `b}a;w f` самое раннее
 * RU: прочтение делает `a;w f` текстовой командой, а GNU sed выполняет `w f`; для `bx\ra;w f` GNU sed читает `a;w f`
 * RU: как текст, а старое прочтение берет `x\ra` как метку и выполняет `w f`; поэтому скрипт проверяется от каждого
 * RU: отличного конца. Возврат каретки, вертикальная табуляция и перевод страницы разделяют команды, как перевод
 * RU: строки, поэтому `bx\rwout` - проблема, а `:x\rp` - нет. Каждое начальное смещение проверяется один раз
 * RU: (прочтение, дошедшее до уже проверенного смещения, на нем останавливается, его результат уже известен), а концы
 * RU: строк и меток ищутся в общих таблицах, поэтому скрипт из многих меток просматривается за линейное время.
 */
export function sedScriptProblem(script: string): string | null {
  const index = new ScriptIndex(script);
  const starts = [0];
  const checked = new Set<number>();
  for (let next = 0; next < starts.length; next += 1) {
    const problem = sedReadingProblem(
      index,
      starts[next] ?? 0,
      checked,
      starts,
    );
    if (problem !== null) {
      return problem;
    }
  }
  return null;
}

// EN: Problem of one reading of the script of `index` from the command boundary `from`, or `null`. Every offset the
// EN: reading reaches is added to `checked`, and the reading stops at an offset already there; this reading continues
// EN: at the earliest end of a label, and every other end of the label that differs from it and is not checked yet is
// EN: appended to `starts` as the start of another reading.
// RU: Проблема одного прочтения скрипта из `index` от границы команды `from` или `null`. Каждое смещение, до которого
// RU: доходит прочтение, добавляется в `checked`, и прочтение останавливается на уже имеющемся там смещении; это
// RU: прочтение продолжается от самого раннего конца метки, а каждый другой конец метки, отличный от него и еще не
// RU: проверенный, добавляется в `starts` как начало другого прочтения.
function sedReadingProblem(
  index: ScriptIndex,
  from: number,
  checked: Set<number>,
  starts: number[],
): string | null {
  const script = index.script;
  let at = from;
  while (at < script.length) {
    if (checked.has(at)) {
      return null;
    }
    checked.add(at);
    at = skipSpaces(script, at);
    const separator = script[at];
    if (separator === undefined) {
      break;
    }
    if (
      separator === ";" ||
      separator === "\n" ||
      separator === "{" ||
      separator === "}"
    ) {
      at += 1;
      continue;
    }
    at = skipAddress(script, at);
    if (at === -1) {
      return "the sed script has an address that is not closed";
    }
    if (script[at] === ",") {
      at = skipAddress(script, skipBlanks(script, at + 1));
      if (at === -1) {
        return "the sed script has an address that is not closed";
      }
    }
    at = skipBlanks(script, at);
    if (script[at] === "!") {
      at = skipBlanks(script, at + 1);
    }
    const command = script[at];
    if (command === undefined) {
      return "the sed script ends with an address without a command";
    }
    if (command === "{" || command === "}" || command === ";") {
      continue;
    }
    if (SED_PRINT_COMMANDS.has(command)) {
      at = skipBlanks(script, at + 1);
      at += (/^[0-9]*/.exec(script.slice(at))?.[0] ?? "").length;
      continue;
    }
    if (command === ":" || "btT".includes(command)) {
      // EN: Every reading of the label end is checked: the earliest end continues this reading, each other distinct end
      // EN: starts another one.
      // RU: Проверяется каждое прочтение конца метки: самый ранний конец продолжает это прочтение, каждый другой
      // RU: отличный конец начинает другое.
      const [earliest = script.length, ...others] = index.labelEnds(at + 1);
      others.forEach((end, position) => {
        if (
          end !== earliest &&
          others.indexOf(end) === position &&
          !checked.has(end)
        ) {
          starts.push(end);
        }
      });
      at = earliest;
      continue;
    }
    if (command === "#" || "aic".includes(command)) {
      // EN: Comment and text commands take the rest of the line (`a`, `i`, `c` print text).
      // RU: Комментарий и текстовые команды занимают остаток строки (`a`, `i`, `c` печатают текст).
      at = index.lineEnd(at);
      continue;
    }
    if (command === "r" || command === "R") {
      // EN: Reading a file prints it; it writes nothing.
      // RU: Чтение файла печатает его и ничего не записывает.
      at = index.lineEnd(at);
      continue;
    }
    if (command === "y" || command === "s") {
      const delimiter = script[at + 1];
      if (delimiter === undefined || delimiter === "\\" || delimiter === "\n") {
        return `the sed command ${command} has no delimiter`;
      }
      const middle = skipDelimited(script, at + 2, delimiter);
      const end = middle === -1 ? -1 : skipDelimited(script, middle, delimiter);
      if (end === -1) {
        return `the sed command ${command} is not closed`;
      }
      if (command === "y") {
        at = end;
        continue;
      }
      const flagsEnd = commandEnd(script, end);
      const flags = script.slice(end, flagsEnd);
      if (/[we]/.test(flags)) {
        return `the sed command s with the flag ${flags.includes("w") ? "w" : "e"} writes a file or runs a program`;
      }
      if (!/^[gpiImM0-9 \t]*$/.test(flags)) {
        return `the sed command s has the unknown flags ${flags}`;
      }
      at = flagsEnd;
      continue;
    }
    if (command === "e" || command === "w" || command === "W") {
      return `the sed command ${command} ${command === "e" ? "runs a program" : "writes a file"}`;
    }
    return `the sed command ${command} is not a known print command`;
  }
  return null;
}

/**
 * EN: Problem of a `sed` call that the read rule `sed -n` allows, or `null` when it only reads: every option must be a
 * EN: read option (in-place, script file and unknown options in any spelling or abbreviation are problems) and every
 * EN: script, given with `-e`/`--expression` or as the first operand, must pass `sedScriptProblem`.
 * RU: Проблема вызова `sed`, разрешенного правилом чтения `sed -n`, или `null`, если он только читает: каждая опция
 * RU: должна быть опцией чтения (правка на месте, файл скрипта и неизвестные опции в любом написании или сокращении -
 * RU: проблемы), и каждый скрипт, заданный через `-e`/`--expression` или первым операндом, должен пройти
 * RU: `sedScriptProblem`.
 */
export function sedReadProblem(args: readonly string[]): string | null {
  const scripts: string[] = [];
  const operands: string[] = [];
  let options = true;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? "";
    if (!options || arg === "-" || !arg.startsWith("-")) {
      operands.push(arg);
      continue;
    }
    if (arg === "--") {
      options = false;
      continue;
    }
    if (arg.startsWith("--")) {
      const [prefix = "", value] = arg.slice(2).split(/=(.*)/s, 2);
      const name = longOption(prefix, SED_LONG);
      if (name === null || !SED_READ_LONG.has(name)) {
        return `the sed option --${prefix} is not a read option (it may edit in place, read a script file or be ambiguous)`;
      }
      if (name === "expression" || name === "line-length") {
        const given = value ?? args[(index += 1)];
        if (given === undefined) {
          return `the sed option --${name} has no value`;
        }
        if (name === "expression") {
          scripts.push(given);
        }
      }
      continue;
    }
    const flags = arg.slice(1);
    for (let at = 0; at < flags.length; at += 1) {
      const flag = flags[at] ?? "";
      if (flag === "e" || flag === "l") {
        const rest = flags.slice(at + 1);
        const given = rest !== "" ? rest : args[(index += 1)];
        if (given === undefined) {
          return `the sed option -${flag} has no value`;
        }
        if (flag === "e") {
          scripts.push(given);
        }
        break;
      }
      if (!SED_READ_FLAGS.has(flag)) {
        return `the sed option -${flag} is not a read option (it may edit in place or read a script file)`;
      }
    }
  }
  if (scripts.length === 0) {
    const script = operands.shift();
    if (script === undefined) {
      return "the sed call has no script";
    }
    scripts.push(script);
  }
  for (const script of scripts) {
    const problem = sedScriptProblem(script);
    if (problem !== null) {
      return problem;
    }
  }
  return null;
}

// EN: Short options of `git grep` that take a value (the rest of the word or the next word).
// RU: Короткие опции `git grep`, принимающие значение (остаток слова или следующее слово).
const GIT_GREP_VALUE_FLAGS = new Set(["e", "f", "A", "B", "C", "m"]);

// EN: Long option of `git grep` that runs a pager program on the matching files.
// RU: Длинная опция `git grep`, запускающая программу-пейджер для найденных файлов.
const GIT_GREP_PAGER = "open-files-in-pager";

/**
 * EN: Problem of a `git grep` call (arguments after `grep`), or `null` when it does not run a pager: `-O` in any
 * EN: bundle and `--open-files-in-pager` or any abbreviation of it (`--o`, `--op`, `--open`, ...) are problems.
 * RU: Проблема вызова `git grep` (аргументы после `grep`) или `null`, если он не запускает пейджер: `-O` в любой
 * RU: связке и `--open-files-in-pager` или любое его сокращение (`--o`, `--op`, `--open`, ...) - проблемы.
 */
export function gitGrepProblem(args: readonly string[]): string | null {
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? "";
    if (arg === "--") {
      return null;
    }
    if (arg.startsWith("--")) {
      const name = arg.slice(2).split("=", 1)[0] ?? "";
      if (name !== "" && GIT_GREP_PAGER.startsWith(name)) {
        return `git grep --${name} runs a pager program`;
      }
      continue;
    }
    if (!arg.startsWith("-") || arg === "-") {
      continue;
    }
    const flags = arg.slice(1);
    for (let at = 0; at < flags.length; at += 1) {
      const flag = flags[at] ?? "";
      if (flag === "O") {
        return "git grep -O runs a pager program";
      }
      if (GIT_GREP_VALUE_FLAGS.has(flag)) {
        if (at === flags.length - 1) {
          index += 1;
        }
        break;
      }
    }
  }
  return null;
}

/**
 * EN: Problem of a simple command whose read allow rule is a program prefix (`sed`, `git grep`), else `null`.
 * RU: Проблема простой команды, чье правило allow для чтения - префикс программы (`sed`, `git grep`), иначе `null`.
 */
export function readFormProblem(words: readonly string[]): string | null {
  if (words[0] === "sed") {
    const problem = sedReadProblem(words.slice(1));
    return problem === null ? null : `${words.join(" ")}: ${problem}`;
  }
  if (words[0] === "git" && words[1] === "grep") {
    const problem = gitGrepProblem(words.slice(2));
    return problem === null ? null : `${words.join(" ")}: ${problem}`;
  }
  return null;
}
