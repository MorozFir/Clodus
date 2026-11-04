// EN: Story ansi-c-quoting-in-sed-rule (finding f-413b69fdd1b9): Bash decodes an ANSI-C quoted word `$'...'` before it
// EN: passes it to `sed`, so the worker read rule must see the decoded script or option. A `sed -n` call whose script or
// EN: option is hidden by escapes (`\r`, `\n`, `\xHH`, `\ooo`, `\uHHHH`) is refused, and `sed -n` calls without `$'`
// EN: keep their result.
// RU: История ansi-c-quoting-in-sed-rule (замечание f-413b69fdd1b9): Bash декодирует слово в кавычках ANSI-C `$'...'`
// RU: до передачи его в `sed`, поэтому правило чтения рабочего должно видеть декодированный скрипт или опцию. Вызов
// RU: `sed -n`, чей скрипт или опция скрыты экранированием (`\r`, `\n`, `\xHH`, `\ooo`, `\uHHHH`), отклоняется, а вызовы
// RU: `sed -n` без `$'` сохраняют свой результат.
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../shared/test-helpers.js";
import { preToolUse } from "./pre-tool-use.js";
import { parseCommandLine } from "./shell.js";
import { bashTool, makeEnv, makeWorkerFixture } from "./test-helpers.js";
import type { HookDecision } from "./types.js";
import { readFormProblem, sedReadProblem } from "./worker-read-forms.js";

afterEach(cleanupTempDirs);

// EN: Words of every simple command of a command line.
// RU: Слова каждой простой команды командной строки.
const wordsOf = (line: string): string[][] =>
  parseCommandLine(line).commands.map((command) => [...command.words]);

// EN: Problem of the worker read rule for a command line, as the Bash check of the worker profile reads it: a line that
// EN: cannot be parsed is a problem, else the first read form problem of its simple commands; `null` when it only reads.
// RU: Проблема правила чтения рабочего для командной строки в том виде, как ее читает проверка Bash профиля рабочего:
// RU: неразбираемая строка - проблема, иначе первая проблема формы чтения ее простых команд; `null`, если она только
// RU: читает.
const readRuleProblem = (line: string): string | null => {
  const parsed = parseCommandLine(line);
  if (parsed.unparsable) {
    return "the command cannot be parsed";
  }
  for (const command of parsed.commands) {
    const problem = readFormProblem(command.words);
    if (problem !== null) {
      return problem;
    }
  }
  return null;
};

// EN: Visible form of a command line with its control characters escaped, for failure messages.
// RU: Видимая форма командной строки с экранированными управляющими символами для сообщений об ошибке.
const shown = (text: string): string => JSON.stringify(text);

// EN: Decision of the pre-tool-use hook for a Bash call of an Orca worker of a bolt.
// RU: Решение хука pre-tool-use для вызова Bash рабочим Orca болта.
async function workerDecisions(
  lines: readonly string[],
): Promise<{ line: string; decision: HookDecision }[]> {
  const fx = await makeWorkerFixture();
  const decisions: { line: string; decision: HookDecision }[] = [];
  for (const line of lines) {
    decisions.push({
      line,
      decision: await preToolUse(bashTool(fx.worktree, line), {
        ...makeEnv(),
        vars: fx.orcaVars,
      }),
    });
  }
  return decisions;
}

// EN: Escape styles of one character inside an ANSI-C quoted word.
// RU: Способы экранирования одного символа внутри слова в кавычках ANSI-C.
const STYLES = ["literal", "hex", "octal", "unicode", "named"] as const;
type Style = (typeof STYLES)[number];

// EN: Named escapes of Bash ANSI-C quoting.
// RU: Именованные escape-последовательности кавычек ANSI-C в Bash.
const NAMED_ESCAPES: Readonly<Record<string, string>> = {
  "\n": "\\n",
  "\t": "\\t",
  "\r": "\\r",
  "\v": "\\v",
  "\f": "\\f",
  "\x07": "\\a",
  "\b": "\\b",
  "\x1b": "\\e",
  "\\": "\\\\",
  "'": "\\'",
  '"': '\\"',
  "?": "\\?",
};

// EN: Characters that are always escaped: blanks and control characters, the quote, the backslash and `;`.
// RU: Символы, которые всегда экранируются: пробельные и управляющие символы, кавычка, обратная косая черта и `;`.
const isSpecial = (char: string): boolean => {
  const code = char.codePointAt(0) ?? 0;
  return code < 0x20 || code === 0x7f || /[\s'\\;]/.test(char);
};

// EN: One character written in an escape style; a special character is never written literally.
// RU: Один символ, записанный способом экранирования; специальный символ никогда не записывается буквально.
function escapeChar(char: string, style: Style): string {
  const code = char.codePointAt(0) ?? 0;
  const chosen: Style = style === "literal" && isSpecial(char) ? "hex" : style;
  if (chosen === "literal") {
    return char;
  }
  if (chosen === "named" && NAMED_ESCAPES[char] !== undefined) {
    return NAMED_ESCAPES[char];
  }
  if (chosen === "octal" && code < 0x100) {
    return `\\${code.toString(8).padStart(3, "0")}`;
  }
  if ((chosen === "hex" || chosen === "named") && code < 0x100) {
    return `\\x${code.toString(16).padStart(2, "0")}`;
  }
  return `\\u${code.toString(16).toUpperCase().padStart(4, "0")}`;
}

// EN: The ANSI-C quoted word `$'...'` that Bash decodes to `text`, each character written in the style at its position.
// RU: Слово в кавычках ANSI-C `$'...'`, которое Bash декодирует в `text`, каждый символ записан способом его позиции.
function ansiC(text: string, styles: readonly Style[]): string {
  // EN: The generated texts are ASCII, so code points are the characters.
  // RU: Сгенерированные тексты состоят из ASCII, поэтому кодовые точки и есть символы.
  const body = Array.from(text)
    .map((char, position) =>
      escapeChar(char, styles[position % styles.length] ?? "hex"),
    )
    .join("");
  return `$'${body}'`;
}

// EN: The single-quoted word that the shell reads as `text`.
// RU: Слово в одинарных кавычках, которое оболочка читает как `text`.
const singleQuoted = (text: string): string =>
  `'${text.replace(/'/g, "'\\''")}'`;

describe("ansi-c-quoting-in-sed-rule#AC-1: sed -n with an ANSI-C quoted script or option is refused", () => {
  it("f-413b69fdd1b9 parseCommandLine decodes the escapes of ANSI-C quoted words as Bash does", () => {
    // EN: Arrange: command lines with ANSI-C quoted words and the words Bash passes to the program.
    // RU: Подготовка: командные строки со словами в кавычках ANSI-C и слова, которые Bash передает программе.
    const cases: readonly (readonly [string, readonly string[]])[] = [
      [
        String.raw`sed -n $':x\re\x20touch\x20/tmp/pwned'`,
        ["sed", "-n", ":x\re touch /tmp/pwned"],
      ],
      [String.raw`sed -n $'#\nw/tmp/out'`, ["sed", "-n", "#\nw/tmp/out"]],
      [String.raw`sed -n -e p $'-i'`, ["sed", "-n", "-e", "p", "-i"]],
      [
        String.raw`sed -n -e$':x\re\x20id' src/x.ts`,
        ["sed", "-n", "-e:x\re id", "src/x.ts"],
      ],
      [String.raw`echo $'a\tb\vc\fd\ae\bf'`, ["echo", "a\tb\vc\fd\x07e\bf"]],
      [String.raw`echo $'\e[0m\E'`, ["echo", "\x1b[0m\x1b"]],
      [String.raw`echo $'\x41\x4a\x9'`, ["echo", "AJ\t"]],
      [String.raw`echo $'\x41B'`, ["echo", "AB"]],
      [String.raw`echo $'\101\1010\60'`, ["echo", "AA00"]],
      [
        String.raw`echo $'\u0041\u00e9\U0001F600'`,
        ["echo", "A\u00e9\u{1F600}"],
      ],
      [String.raw`echo $'it\'s \"q\" \\ \?'`, ["echo", `it's "q" \\ ?`]],
      [String.raw`echo $'a\\'`, ["echo", "a\\"]],
      [String.raw`echo $'\cA\ca'`, ["echo", "\x01\x01"]],
      [String.raw`echo $'\q\z'`, ["echo", "\\q\\z"]],
      [String.raw`echo x$'\x41'y'z'`, ["echo", "xAyz"]],
      [String.raw`echo $'' x`, ["echo", "", "x"]],
      [String.raw`echo $'a\0b'`, ["echo", "a"]],
    ];

    // EN: Act: parse every line.
    // RU: Действие: разобрать каждую строку.
    const wrong = cases
      .map(([line, expected]) => ({
        line,
        expected,
        parsed: parseCommandLine(line),
      }))
      .filter(
        ({ expected, parsed }) =>
          parsed.unparsable ||
          JSON.stringify(parsed.commands.map((command) => command.words)) !==
            JSON.stringify([expected]),
      )
      .map(
        ({ line, expected, parsed }) =>
          `${line}: expected ${shown(JSON.stringify(expected))}, got ${shown(
            JSON.stringify(parsed.commands.map((command) => command.words)),
          )}${parsed.unparsable ? " (unparsable)" : ""}`,
      );

    // EN: Assert: every line is parsed into the decoded words.
    // RU: Проверка: каждая строка разобрана в декодированные слова.
    expect(wrong).toEqual([]);
  });

  it("f-413b69fdd1b9 parseCommandLine marks an ANSI-C quoted word that does not close as unparsable", () => {
    // EN: Arrange: an escaped quote does not close an ANSI-C quoted word, so these words never close.
    // RU: Подготовка: экранированная кавычка не закрывает слово в кавычках ANSI-C, поэтому эти слова не закрываются.
    const lines = [
      String.raw`sed -n $'p\' src/x.ts`,
      String.raw`sed -n $':x\re\x20id\'`,
      String.raw`sed -n -e p $'-i\'`,
      String.raw`sed -n $'p`,
    ];

    // EN: Act: parse every line and check it with the read rule.
    // RU: Действие: разобрать каждую строку и проверить ее правилом чтения.
    const parsable = lines.filter(
      (line) => !parseCommandLine(line).unparsable,
    );
    const allowed = lines.filter((line) => readRuleProblem(line) === null);

    // EN: Assert: every line is unparsable and so refused.
    // RU: Проверка: каждая строка неразбираема и поэтому отклонена.
    expect(parsable).toEqual([]);
    expect(allowed).toEqual([]);
  });

  it("f-413b69fdd1b9 the sed read rule refuses sed -n calls whose script or option is ANSI-C quoted", () => {
    // EN: Arrange: scripts that write or run, and options that edit in place or read a script file, hidden by escapes.
    // RU: Подготовка: скрипты записи или запуска и опции правки на месте или чтения файла скрипта, скрытые экранированием.
    const lines = [
      String.raw`sed -n $':x\re\x20touch\x20/tmp/pwned'`,
      String.raw`sed -n $':x\re\x20touch\x20/tmp/pwned' src/x.ts`,
      String.raw`sed -n $'#\nw/tmp/out'`,
      String.raw`sed -n $'#\nw/tmp/out' src/x.ts`,
      String.raw`sed -n $'bx\x0dWout' src/x.ts`,
      String.raw`sed -n $'t\fe\x20id' src/x.ts`,
      String.raw`sed -n $':x\015e\040id' src/x.ts`,
      String.raw`sed -n $':x\u000de\u0020id' src/x.ts`,
      String.raw`sed -n $':x\U0000000de\U00000020id' src/x.ts`,
      String.raw`sed -n -e$':x\re\x20id' src/x.ts`,
      String.raw`sed -n -e $'#\nw/tmp/out' src/x.ts`,
      String.raw`sed -n --expression=$'#\nw/tmp/out' src/x.ts`,
      String.raw`sed -n --expression $':x\re\x20id' src/x.ts`,
      String.raw`sed -n -e p $'-i'`,
      String.raw`sed -n -e p $'-i' src/x.ts`,
      String.raw`sed -n -e p $'\x2di' src/x.ts`,
      String.raw`sed -n -e p $'-\151' src/x.ts`,
      String.raw`sed -n -e p $'--in-place' src/x.ts`,
      String.raw`sed -n -e p $'-f/tmp/script' src/x.ts`,
      String.raw`sed -n -e p $'--expression=w\x20/tmp/out' src/x.ts`,
    ];

    // EN: Act: check every line with the read rule.
    // RU: Действие: проверить каждую строку правилом чтения.
    const allowed = lines.filter((line) => readRuleProblem(line) === null);

    // EN: Assert: every line is refused.
    // RU: Проверка: каждая строка отклонена.
    expect(allowed).toEqual([]);
  });

  it("f-413b69fdd1b9 a bolt worker running sed -n with an ANSI-C quoted script or option is denied", async () => {
    // EN: Arrange: the trigger lines of the finding and other escape forms.
    // RU: Подготовка: строки-триггеры замечания и другие формы экранирования.
    const lines = [
      String.raw`sed -n $':x\re\x20touch\x20/tmp/pwned' src/x.ts`,
      String.raw`sed -n $'#\nw/tmp/out' src/x.ts`,
      String.raw`sed -n -e p $'-i' src/x.ts`,
      String.raw`sed -n -e$':x\re\x20id' src/x.ts`,
      String.raw`sed -n --expression=$'#\nw/tmp/out' src/x.ts`,
      String.raw`sed -n $':x\015e\040id' src/x.ts`,
      String.raw`sed -n $':x\u000de\u0020id' src/x.ts`,
      String.raw`sed -n -e p $'\x2di' src/x.ts`,
    ];

    // EN: Act: the worker issues every line.
    // RU: Действие: рабочий выполняет каждую строку.
    const decisions = await workerDecisions(lines);

    // EN: Assert: every line is denied.
    // RU: Проверка: каждая строка запрещена.
    const allowed = decisions
      .filter(({ decision }) => decision.kind !== "deny")
      .map(({ line, decision }) => `${line}: ${decision.kind}`);
    expect(allowed).toEqual([]);
  });

  it("f-413b69fdd1b9 property: a sed script the read rule refuses stays refused when written as an ANSI-C quoted word", () => {
    // EN: Arrange: scripts that write or run after a label, a branch or a comment and a separator, and an escape style
    // EN: for every position; special characters are always escaped.
    // RU: Подготовка: скрипты записи или запуска после метки, перехода или комментария и разделителя и способ
    // RU: экранирования для каждой позиции; специальные символы всегда экранируются.
    const parts = fc.record({
      head: fc.constantFrom(
        ":x",
        ":end",
        "b",
        "bx",
        "t",
        "T x",
        "#",
        "#c",
        "1p;",
      ),
      separator: fc.constantFrom("\r", "\n", "\v", "\f", ";", " ", "\t"),
      writer: fc.constantFrom(
        "w /tmp/out",
        "W /tmp/out",
        "e",
        "e id",
        "s/a/b/w /tmp/out",
        "s/a/b/e",
      ),
      styles: fc.array(fc.constantFrom(...STYLES), {
        minLength: 1,
        maxLength: 24,
      }),
      file: fc.constantFrom("", " src/x.ts"),
    });

    // EN: Line of one generated case that the read rule allows although the plain script is refused, or `null`.
    // RU: Строка одного сгенерированного случая, которую правило чтения разрешает, хотя простой скрипт отклонен, или
    // RU: `null`.
    const missedOf = (part: {
      head: string;
      separator: string;
      writer: string;
      styles: Style[];
      file: string;
    }): string | null => {
      const script = `${part.head}${part.separator}${part.writer}`;
      if (sedReadProblem(["-n", script]) === null) {
        return null;
      }
      const line = `sed -n ${ansiC(script, part.styles)}${part.file}`;
      return readRuleProblem(line) === null ? shown(line) : null;
    };

    // EN: Act: run the property without throwing; a case holds when its line is refused.
    // RU: Действие: выполнить свойство без исключений; случай выполняется, если его строка отклонена.
    const result = fc.check(
      fc.property(parts, (part) => missedOf(part) === null),
      { numRuns: 300 },
    );

    // EN: Assert: no counterexample; on failure the missed line of the counterexample is shown.
    // RU: Проверка: контрпримера нет; при ошибке показывается пропущенная строка контрпримера.
    const counterexample = result.counterexample?.[0];
    expect(
      counterexample === undefined ? null : missedOf(counterexample),
    ).toBeNull();
    expect(result.failed).toBe(false);
  });
});

// EN: `sed -n` commands without `$'`, the words the shell passes, whether the read rule allows them, and a twin spelled
// EN: with an ANSI-C quoted word that Bash decodes to the same words.
// RU: Команды `sed -n` без `$'`, слова, которые передает оболочка, разрешает ли их правило чтения, и двойник, записанный
// RU: словом в кавычках ANSI-C, которое Bash декодирует в те же слова.
const PLAIN_COMMANDS: readonly {
  readonly line: string;
  readonly words: readonly string[];
  readonly allowed: boolean;
  readonly twin: string;
}[] = [
  {
    line: "sed -n '$p' src/x.ts",
    words: ["sed", "-n", "$p", "src/x.ts"],
    allowed: true,
    twin: "sed -n $'$p' src/x.ts",
  },
  {
    line: "sed -n 1,3p src/x.ts",
    words: ["sed", "-n", "1,3p", "src/x.ts"],
    allowed: true,
    twin: "sed -n $'1,3p' src/x.ts",
  },
  {
    line: "sed -n '/x/p' src/x.ts",
    words: ["sed", "-n", "/x/p", "src/x.ts"],
    allowed: true,
    twin: "sed -n $'/x/p' src/x.ts",
  },
  {
    line: 'sed -n "$p" src/x.ts',
    words: ["sed", "-n", "$p", "src/x.ts"],
    allowed: true,
    twin: String.raw`sed -n $'\x24p' src/x.ts`,
  },
  {
    line: String.raw`sed -n \$p src/x.ts`,
    words: ["sed", "-n", "$p", "src/x.ts"],
    allowed: true,
    twin: String.raw`sed -n $'\044p' src/x.ts`,
  },
  {
    line: "sed -n ':a;N;$!ba;p' src/x.ts",
    words: ["sed", "-n", ":a;N;$!ba;p", "src/x.ts"],
    allowed: true,
    twin: String.raw`sed -n $':a\x3bN\x3b$!ba\x3bp' src/x.ts`,
  },
  {
    line: "sed -n -e 1p -e '$p' src/x.ts",
    words: ["sed", "-n", "-e", "1p", "-e", "$p", "src/x.ts"],
    allowed: true,
    twin: "sed -n -e $'1p' -e $'$p' src/x.ts",
  },
  {
    line: "sed -n ':x\rp' src/x.ts",
    words: ["sed", "-n", ":x\rp", "src/x.ts"],
    allowed: true,
    twin: String.raw`sed -n $':x\rp' src/x.ts`,
  },
  {
    line: "sed -n 'w /tmp/out' src/x.ts",
    words: ["sed", "-n", "w /tmp/out", "src/x.ts"],
    allowed: false,
    twin: String.raw`sed -n $'w\x20/tmp/out' src/x.ts`,
  },
  {
    line: "sed -n '1e id' src/x.ts",
    words: ["sed", "-n", "1e id", "src/x.ts"],
    allowed: false,
    twin: String.raw`sed -n $'1e\040id' src/x.ts`,
  },
  {
    line: "sed -n -i p src/x.ts",
    words: ["sed", "-n", "-i", "p", "src/x.ts"],
    allowed: false,
    twin: "sed -n $'-i' p src/x.ts",
  },
];

describe("ansi-c-quoting-in-sed-rule#AC-2: sed -n without ANSI-C quoting keeps its result", () => {
  it("keeps the words and the read rule result of sed -n commands without ANSI-C quoting and reads their ANSI-C twins as the same words", () => {
    // EN: Arrange: words with a dollar sign or a quote that are not ANSI-C quoting stay as they are.
    // RU: Подготовка: слова со знаком доллара или кавычкой, которые не являются кавычками ANSI-C, остаются как есть.
    const literal: readonly (readonly [string, readonly string[]])[] = [
      ["echo '$p'", ["echo", "$p"]],
      [`echo "$'x'"`, ["echo", "$'x'"]],
      [String.raw`echo \$'x'`, ["echo", "$x"]],
      [`echo "$"'x'`, ["echo", "$x"]],
      ["echo $p", ["echo", "$p"]],
      [String.raw`echo '\x41'`, ["echo", String.raw`\x41`]],
    ];

    // EN: Act: parse every plain line and check it with the read rule, then parse every twin.
    // RU: Действие: разобрать каждую простую строку и проверить ее правилом чтения, затем разобрать каждого двойника.
    const changedLiteral = literal
      .filter(
        ([line, words]) =>
          JSON.stringify(wordsOf(line)) !== JSON.stringify([words]),
      )
      .map(([line]) => line);
    const changedPlain = PLAIN_COMMANDS.filter(
      ({ line, words, allowed }) =>
        JSON.stringify(wordsOf(line)) !== JSON.stringify([words]) ||
        (readRuleProblem(line) === null) !== allowed,
    ).map(({ line }) => shown(line));
    const differentTwins = PLAIN_COMMANDS.filter(
      ({ twin, words, allowed }) =>
        parseCommandLine(twin).unparsable ||
        JSON.stringify(wordsOf(twin)) !== JSON.stringify([words]) ||
        (readRuleProblem(twin) === null) !== allowed,
    ).map(
      ({ twin }) => `${twin}: ${shown(JSON.stringify(wordsOf(twin)))}`,
    );

    // EN: Assert: plain lines keep their words and result; each twin has the same words and result.
    // RU: Проверка: простые строки сохраняют слова и результат; у каждого двойника те же слова и результат.
    expect(changedLiteral).toEqual([]);
    expect(changedPlain).toEqual([]);
    expect(differentTwins).toEqual([]);
  });

  it("a bolt worker keeps its decisions on sed -n commands without ANSI-C quoting and decides their ANSI-C twins the same way", async () => {
    // EN: Act: the worker issues every plain line and every twin.
    // RU: Действие: рабочий выполняет каждую простую строку и каждого двойника.
    const plain = await workerDecisions(
      PLAIN_COMMANDS.map(({ line }) => line),
    );
    const twins = await workerDecisions(
      PLAIN_COMMANDS.map(({ twin }) => twin),
    );
    const kindOf = (allowed: boolean): string => (allowed ? "allow" : "deny");

    // EN: Assert: the plain lines are allowed or denied as before, the twins are decided the same way.
    // RU: Проверка: простые строки разрешены или запрещены, как раньше, двойники решены так же.
    expect(
      plain.map(({ line, decision }) => `${shown(line)}: ${decision.kind}`),
    ).toEqual(
      PLAIN_COMMANDS.map(
        ({ line, allowed }) => `${shown(line)}: ${kindOf(allowed)}`,
      ),
    );
    expect(
      twins.map(({ line, decision }) => `${shown(line)}: ${decision.kind}`),
    ).toEqual(
      PLAIN_COMMANDS.map(
        ({ twin, allowed }) => `${shown(twin)}: ${kindOf(allowed)}`,
      ),
    );
  });

  it("property: for any sed -n script the single-quoted spelling keeps its words and read rule result and the ANSI-C spelling is read as the same words", () => {
    // EN: Arrange: scripts over characters that matter to the shell and to sed, and an escape style for every position.
    // RU: Подготовка: скрипты из символов, значимых для оболочки и для sed, и способ экранирования для каждой позиции.
    const parts = fc.record({
      script: fc
        .array(
          fc.constantFrom(
            "p",
            "w",
            "e",
            "1",
            "$",
            "!",
            ";",
            ":",
            "#",
            "/",
            "x",
            " ",
            "\t",
            "\n",
            "\r",
            "'",
            "\\",
            '"',
            "-",
            "i",
            "{",
            "}",
            "N",
            "b",
          ),
          { minLength: 1, maxLength: 12 },
        )
        .map((chars) => chars.join("")),
      styles: fc.array(fc.constantFrom(...STYLES), {
        minLength: 1,
        maxLength: 12,
      }),
    });

    // EN: Wrong readings of one generated case: the single-quoted line read as other words or with another result,
    // EN: the ANSI-C line read as other words.
    // RU: Неверные прочтения одного сгенерированного случая: строка в одинарных кавычках прочитана как другие слова
    // RU: или с другим результатом, строка ANSI-C прочитана как другие слова.
    const wrongOf = (part: { script: string; styles: Style[] }): string[] => {
      const expected = JSON.stringify([
        ["sed", "-n", part.script, "src/x.ts"],
      ]);
      const before = sedReadProblem(["-n", part.script, "src/x.ts"]) === null;
      const plain = `sed -n ${singleQuoted(part.script)} src/x.ts`;
      const quoted = `sed -n ${ansiC(part.script, part.styles)} src/x.ts`;
      return [
        ...(JSON.stringify(wordsOf(plain)) === expected &&
        !parseCommandLine(plain).unparsable &&
        (readRuleProblem(plain) === null) === before
          ? []
          : [`plain changed: ${shown(plain)}`]),
        ...(JSON.stringify(wordsOf(quoted)) === expected &&
        !parseCommandLine(quoted).unparsable
          ? []
          : [
              `ANSI-C read differently: ${shown(quoted)} -> ${shown(
                JSON.stringify(wordsOf(quoted)),
              )}`,
            ]),
      ];
    };

    // EN: Act: run the property without throwing; a case holds when it has no wrong reading.
    // RU: Действие: выполнить свойство без исключений; случай выполняется, если в нем нет неверного прочтения.
    const result = fc.check(
      fc.property(parts, (part) => wrongOf(part).length === 0),
      { numRuns: 300 },
    );

    // EN: Assert: no counterexample; on failure the wrong readings of the counterexample are shown.
    // RU: Проверка: контрпримера нет; при ошибке показываются неверные прочтения контрпримера.
    const counterexample = result.counterexample?.[0];
    expect(
      counterexample === undefined ? [] : wrongOf(counterexample),
    ).toEqual([]);
    expect(result.failed).toBe(false);
  });
});

// EN: Fix pass 1. The value of an ANSI-C quoted word must be the value the shell passes, or the line must fail closed. A
// EN: decoded NUL followed by more text of the same word is read differently by bash (only the rest of the `$'...'`
// EN: segment is dropped) and by zsh (the whole word ends at the NUL), and the brace hex form `\x{H...}` is decoded by
// EN: bash but not by zsh; such lines are unparsable and so refused. The pair `$$` before a quote is the PID parameter
// EN: followed by a plain single-quoted string, not ANSI-C quoting.
// RU: Исправление 1. Значение слова в кавычках ANSI-C должно совпадать со значением, которое передает оболочка, иначе
// RU: строка отклоняется. Декодированный NUL, за которым в том же слове идет еще текст, bash и zsh читают по-разному (bash
// RU: отбрасывает только остаток сегмента `$'...'`, zsh заканчивает все слово на NUL), а шестнадцатеричную форму с
// RU: фигурными скобками `\x{H...}` bash декодирует, а zsh нет; такие строки неразбираемы и поэтому отклоняются. Пара `$$`
// RU: перед кавычкой - параметр PID и обычная строка в одинарных кавычках, а не кавычки ANSI-C.

// EN: Lines of the list that `parseCommandLine` does not mark as unparsable, with the words it read.
// RU: Строки списка, которые `parseCommandLine` не помечает как неразбираемые, со словами, которые он прочитал.
const parsableOf = (lines: readonly string[]): string[] =>
  lines
    .map((line) => ({ line, parsed: parseCommandLine(line) }))
    .filter(({ parsed }) => !parsed.unparsable)
    .map(
      ({ line, parsed }) =>
        `${line} -> ${shown(
          JSON.stringify(parsed.commands.map((command) => command.words)),
        )}`,
    );

// EN: Lines of the list that the pre-tool-use hook does not deny for a Bash call of an Orca worker of a bolt.
// RU: Строки списка, которые хук pre-tool-use не запрещает для вызова Bash рабочим Orca болта.
const notDeniedOf = async (lines: readonly string[]): Promise<string[]> =>
  (await workerDecisions(lines))
    .filter(({ decision }) => decision.kind !== "deny")
    .map(({ line, decision }) => `${line}: ${decision.kind}`);

// EN: Escapes that bash decodes to NUL inside `$'...'`.
// RU: Escape-последовательности, которые bash декодирует в NUL внутри `$'...'`.
const NUL_ESCAPES = [
  String.raw`\0`,
  String.raw`\00`,
  String.raw`\000`,
  String.raw`\x0`,
  String.raw`\x00`,
  String.raw`\u0000`,
  String.raw`\U00000000`,
  String.raw`\c@`,
] as const;

describe("ansi-c-quoting-in-sed-rule#AC-1: fix pass 1 repro tests", () => {
  it("f-6e38af0037dc parseCommandLine marks a word with text after a decoded NUL of an ANSI-C quoted segment as unparsable", () => {
    // EN: Arrange: words where text follows a decoded NUL in the same word, for every NUL spelling, as a sed option, a git
    // EN: subcommand, a redirect target and a plain argument; bash and zsh pass different words for each of them.
    // RU: Подготовка: слова, где за декодированным NUL в том же слове идет текст, для каждой записи NUL, как опция sed,
    // RU: подкоманда git, цель перенаправления и обычный аргумент; bash и zsh передают для каждого из них разные слова.
    const lines = [
      String.raw`sed -n $'-e\0'p '1e touch /tmp/pwned' README.md`,
      ...NUL_ESCAPES.map((nul) => `sed -n $'-e${nul}'p '1e id' src/x.ts`),
      String.raw`sed -n $'-e\0p'p '1e id' src/x.ts`,
      String.raw`sed -n $'-e\0'$'p' '1e id' src/x.ts`,
      String.raw`sed -n $'-e\0'"p" '1e id' src/x.ts`,
      String.raw`git $'push\0'x origin dev`,
      String.raw`sed -n p src/x.ts > $'/tmp/out\0'/../src/y.ts`,
      String.raw`echo $'a\0b'c`,
      String.raw`echo x$'\0'y`,
    ];

    // EN: Act: parse every line.
    // RU: Действие: разобрать каждую строку.
    const parsable = parsableOf(lines);

    // EN: Assert: every line is unparsable.
    // RU: Проверка: каждая строка неразбираема.
    expect(parsable).toEqual([]);
  });

  it("f-6e38af0037dc a bolt worker running sed -n with text after a decoded NUL of an ANSI-C quoted option is denied", async () => {
    // EN: Arrange: the trigger line of the finding (zsh passes `-e` and the script `1e ...`) and other NUL spellings.
    // RU: Подготовка: строка-триггер замечания (zsh передает `-e` и скрипт `1e ...`) и другие записи NUL.
    const lines = [
      String.raw`sed -n $'-e\0'p '1e touch /tmp/pwned' README.md`,
      String.raw`sed -n $'-e\x00'p '1e id' src/x.ts`,
      String.raw`sed -n $'-e\u0000'p '1e id' src/x.ts`,
      String.raw`sed -n $'-e\c@'p '1e id' src/x.ts`,
    ];

    // EN: Act: the worker issues every line.
    // RU: Действие: рабочий выполняет каждую строку.
    const notDenied = await notDeniedOf(lines);

    // EN: Assert: every line is denied.
    // RU: Проверка: каждая строка запрещена.
    expect(notDenied).toEqual([]);
  });

  it("f-0196678b307a f-463848203674 parseCommandLine marks an ANSI-C quoted word with the brace hex form as unparsable", () => {
    // EN: Arrange: `\x{H...}` with and without the closing brace and without digits, in a redirect target, a sed option, a
    // EN: sed script and a plain argument.
    // RU: Подготовка: `\x{H...}` с закрывающей скобкой и без нее и без цифр, в цели перенаправления, опции sed, скрипте
    // RU: sed и обычном аргументе.
    const lines = [
      String.raw`sed -n p README.md > $'\x{2f}home\x{2f}u\x{2f}.bashrc'`,
      String.raw`sed -n -e d $'\x{2d}i' src/x.ts`,
      String.raw`sed -n $'\x{70}' src/x.ts`,
      String.raw`echo $'\x{000041}B'`,
      String.raw`echo $'\x{41'`,
      String.raw`echo $'a\x{}b'c`,
      String.raw`echo x$'\x{2f}'`,
    ];

    // EN: Act: parse every line.
    // RU: Действие: разобрать каждую строку.
    const parsable = parsableOf(lines);

    // EN: Assert: every line is unparsable.
    // RU: Проверка: каждая строка неразбираема.
    expect(parsable).toEqual([]);
  });

  it("f-0196678b307a f-463848203674 a bolt worker using the brace hex form for a redirect target or a sed option is denied", async () => {
    // EN: Arrange: a redirect whose bash target is absolute, written from the worktree and from an owned directory, and a
    // EN: sed option that bash decodes to `-i`.
    // RU: Подготовка: перенаправление, цель которого в bash абсолютна, из рабочего дерева и из собственного каталога, и
    // RU: опция sed, которую bash декодирует в `-i`.
    const lines = [
      String.raw`sed -n p README.md > $'\x{2f}home\x{2f}u\x{2f}.bashrc'`,
      String.raw`cd src && sed -n p x.ts > $'\x{2f}tmp\x{2f}out'`,
      String.raw`sed -n -e d $'\x{2d}i' src/x.ts`,
      String.raw`sed -n -e p $'\x{2d}i' src/x.ts`,
    ];

    // EN: Act: the worker issues every line.
    // RU: Действие: рабочий выполняет каждую строку.
    const notDenied = await notDeniedOf(lines);

    // EN: Assert: every line is denied.
    // RU: Проверка: каждая строка запрещена.
    expect(notDenied).toEqual([]);
  });

  it("f-37409fec36cb parseCommandLine reads $$ before a quote as the PID parameter and a single-quoted string, not ANSI-C quoting", () => {
    // EN: Arrange: `$$` pairs before a quote at the top level and inside `$( )`, and the words bash passes (the parameter
    // EN: `$$` is kept as text, as the parser keeps every parameter).
    // RU: Подготовка: пары `$$` перед кавычкой на верхнем уровне и внутри `$( )` и слова, которые передает bash
    // RU: (параметр `$$` сохраняется как текст, как парсер сохраняет любой параметр).
    const top: readonly (readonly [string, readonly string[]])[] = [
      [String.raw`echo $$'\x41'`, ["echo", String.raw`$$\x41`]],
      [String.raw`echo $$$'\x41'`, ["echo", "$$A"]],
      [String.raw`echo $$$$'\x41'`, ["echo", String.raw`$$$$\x41`]],
      [String.raw`echo a$$'\n'b`, ["echo", String.raw`a$$\nb`]],
    ];
    const nested: readonly (readonly [string, readonly string[]])[] = [
      [String.raw`echo $(echo $$'\x41')`, ["echo", String.raw`$$\x41`]],
      [String.raw`echo $(echo $$$'\x41')`, ["echo", "$$A"]],
      [String.raw`echo $(echo $$')')`, ["echo", "$$)"]],
    ];

    // EN: Act: parse every line; a top-level case holds when the line is exactly its words, a nested case when one of
    // EN: its simple commands has the expected words.
    // RU: Действие: разобрать каждую строку; случай верхнего уровня выполняется, если строка - ровно его слова,
    // RU: вложенный - если у одной из его простых команд ожидаемые слова.
    const describeWrong = (
      line: string,
      expected: readonly string[],
    ): string => {
      const parsed = parseCommandLine(line);
      return `${line}: expected ${shown(JSON.stringify(expected))}, got ${shown(
        JSON.stringify(parsed.commands.map((command) => command.words)),
      )}${parsed.unparsable ? " (unparsable)" : ""}`;
    };
    const wrong = [
      ...top
        .filter(
          ([line, expected]) =>
            parseCommandLine(line).unparsable ||
            JSON.stringify(wordsOf(line)) !== JSON.stringify([expected]),
        )
        .map(([line, expected]) => describeWrong(line, expected)),
      ...nested
        .filter(
          ([line, expected]) =>
            parseCommandLine(line).unparsable ||
            !wordsOf(line).some(
              (words) => JSON.stringify(words) === JSON.stringify(expected),
            ),
        )
        .map(([line, expected]) => describeWrong(line, expected)),
    ];

    // EN: Assert: every line is read with `$$` as a parameter.
    // RU: Проверка: каждая строка прочитана с `$$` как параметром.
    expect(wrong).toEqual([]);
  });
});
