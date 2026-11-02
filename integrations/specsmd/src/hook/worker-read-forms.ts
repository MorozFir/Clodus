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

const skipSpaces = (script: string, at: number): number => {
  let index = at;
  while (script[index] === " " || script[index] === "\t") {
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

// EN: Index after the label of a `:`, `b`, `t` or `T` command whose letter ends before `at`: blanks are skipped, then the
// EN: label runs up to a blank, `;`, newline or `}` (GNU sed ends a label at a blank or `;`; ending it at the earliest of
// EN: these characters reads every possible next command, so a write or run command after a label is never hidden).
// RU: Индекс после метки команды `:`, `b`, `t` или `T`, чья буква заканчивается перед `at`: пробелы пропускаются, затем
// RU: метка идет до пробела, `;`, перевода строки или `}` (GNU sed заканчивает метку на пробеле или `;`; окончание на
// RU: самом раннем из этих символов читает каждую возможную следующую команду, поэтому запись или запуск после метки
// RU: никогда не скрыты).
function labelEnd(script: string, at: number): number {
  const start = skipSpaces(script, at);
  const rest = script.slice(start).search(/[ \t;\n}]/);
  return rest === -1 ? script.length : start + rest;
}

/**
 * EN: Problem of a `sed` script, or `null` when every command only prints: `e`, `w`, `W`, an `s` command with the flag
 * EN: `w` or `e`, an unknown command and a script that cannot be read are problems. A label or branch command ends at
 * EN: its label, so the commands after `;` are checked as well.
 * RU: Проблема скрипта `sed` или `null`, если каждая команда только печатает: `e`, `w`, `W`, команда `s` с флагом `w`
 * RU: или `e`, неизвестная команда и нечитаемый скрипт - проблемы. Команда метки или перехода заканчивается на своей
 * RU: метке, поэтому команды после `;` тоже проверяются.
 */
export function sedScriptProblem(script: string): string | null {
  let at = 0;
  while (at < script.length) {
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
      at = skipAddress(script, skipSpaces(script, at + 1));
      if (at === -1) {
        return "the sed script has an address that is not closed";
      }
    }
    at = skipSpaces(script, at);
    if (script[at] === "!") {
      at = skipSpaces(script, at + 1);
    }
    const command = script[at];
    if (command === undefined) {
      return "the sed script ends with an address without a command";
    }
    if (command === "{" || command === "}" || command === ";") {
      continue;
    }
    if (SED_PRINT_COMMANDS.has(command)) {
      at = skipSpaces(script, at + 1);
      at += (/^[0-9]*/.exec(script.slice(at))?.[0] ?? "").length;
      continue;
    }
    if (command === ":" || "btT".includes(command)) {
      at = labelEnd(script, at + 1);
      continue;
    }
    if (command === "#" || "aic".includes(command)) {
      // EN: Comment and text commands take the rest of the line (`a`, `i`, `c` print text).
      // RU: Комментарий и текстовые команды занимают остаток строки (`a`, `i`, `c` печатают текст).
      const end = script.indexOf("\n", at);
      at = end === -1 ? script.length : end + 1;
      continue;
    }
    if (command === "r" || command === "R") {
      // EN: Reading a file prints it; it writes nothing.
      // RU: Чтение файла печатает его и ничего не записывает.
      const end = script.indexOf("\n", at);
      at = end === -1 ? script.length : end + 1;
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
