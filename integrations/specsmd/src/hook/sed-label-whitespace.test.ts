// EN: Story sed-label-whitespace (findings f-0ebf1edd39f9, f-e85a0b50b3c9, f-72362571037b): GNU sed ends the label of
// EN: a `:`, `b`, `t` or `T` command at any space character (blank, tab, newline, CR, VT, FF) or `;`. A write or run
// EN: command placed after a label ended by CR, VT or FF must be reported by the worker read rule under every reading of
// EN: where the label ends, named labels followed by blanks and `}` included, while scripts that only print stay allowed.
// RU: История sed-label-whitespace (замечания f-0ebf1edd39f9, f-e85a0b50b3c9, f-72362571037b): GNU sed заканчивает метку
// RU: команды `:`, `b`, `t` или `T` на любом пробельном символе (пробел, табуляция, перевод строки, CR, VT, FF) или `;`.
// RU: Команда записи или запуска после метки, закончившейся на CR, VT или FF, должна сообщаться правилом чтения рабочего
// RU: при любом прочтении конца метки, включая именованные метки с пробелами и `}`, а скрипты только печати остаются
// RU: разрешенными.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { sedReadProblem, sedScriptProblem } from "./worker-read-forms.js";

// EN: Label and branch commands.
// RU: Команды метки и перехода.
const LABELS = ["b", "t", "T", ":"] as const;

// EN: Label names, the empty one included (an empty `b`, `t`, `T` label jumps to the end of the script).
// RU: Имена меток, включая пустое (пустая метка `b`, `t`, `T` - переход в конец скрипта).
const NAMES = ["", "x", "end", "loop1"] as const;

// EN: Space characters that GNU sed treats as the end of a label besides blank, tab and newline.
// RU: Пробельные символы, которыми GNU sed заканчивает метку помимо пробела, табуляции и перевода строки.
const SPACES = ["\r", "\v", "\f"] as const;

// EN: Text commands that take the rest of the line as text.
// RU: Текстовые команды, принимающие остаток строки как текст.
const TEXTS = ["a", "i", "c"] as const;

// EN: Commands placed after a text command and `;`; they write a file or run a program.
// RU: Команды после текстовой команды и `;`; они пишут файл или запускают программу.
const WRITERS = ["w f", "W f", "e ls", "s/x/y/w f"] as const;

// EN: Commands placed right after the label end; they write a file or run a program and contain no blank that would end
// EN: a label read past the CR, VT or FF.
// RU: Команды сразу после конца метки; они пишут файл или запускают программу и не содержат пробела, который закончил
// RU: бы метку, прочитанную дальше CR, VT или FF.
const DIRECT_WRITERS = [
  "wout",
  "Wout",
  "e",
  "e id",
  "s/x/y/wout",
  "s/x/y/e",
] as const;

// EN: Commands placed before the label; the label command is not always the first one of the script.
// RU: Команды перед меткой; команда метки не всегда первая в скрипте.
const PREFIXES = ["", "p;", "1d;"] as const;

// EN: Every script `<prefix><label><name><space><text>;<writer>` and `<prefix><label><name><space><direct writer>`.
// RU: Каждый скрипт `<префикс><метка><имя><пробел><текст>;<запись>` и `<префикс><метка><имя><пробел><прямая запись>`.
const HIDDEN_AFTER_SPACE: readonly string[] = PREFIXES.flatMap((prefix) =>
  LABELS.flatMap((label) =>
    NAMES.flatMap((name) =>
      SPACES.flatMap((space) => [
        ...TEXTS.flatMap((text) =>
          WRITERS.map(
            (writer) => `${prefix}${label}${name}${space}${text};${writer}`,
          ),
        ),
        ...DIRECT_WRITERS.map(
          (writer) => `${prefix}${label}${name}${space}${writer}`,
        ),
      ]),
    ),
  ),
);

// EN: Trigger scripts of a worker `sed -n` call with a raw CR, VT or FF inside the quoted script.
// RU: Скрипты-триггеры вызова `sed -n` рабочим с CR, VT или FF внутри скрипта в кавычках.
const TRIGGERS = [
  ":x\rwout.txt",
  ":x\vwout.txt",
  ":x\fwout.txt",
  "b\rwout",
  "t\vWout",
  "T\fs/a/b/wout",
  "p;:x\re",
  "t\fe id",
  "t\re id",
  "bx\r:x\rW out",
] as const;

// EN: Blanks between the label command and a named label.
// RU: Пробелы между командой метки и именованной меткой.
const BLANKS = ["", " ", "\t", "  "] as const;

// EN: Names of named labels.
// RU: Имена именованных меток.
const NAMED = ["x", "end", "loop1"] as const;

// EN: Characters that end a named label before a direct writer under at least one reading.
// RU: Символы, которые заканчивают именованную метку перед прямой записью хотя бы при одном прочтении.
const LABEL_ENDS = [" ", "\t", ";", "\n", "}", "\r", "\v", "\f"] as const;

// EN: Scripts with a named label, blanks and `}` after the label: the convention form `<label> <name>}<text>;<writer>`,
// EN: a direct writer after the label end, a block closed after a label ended by CR, VT or FF, and a block whose writer
// EN: follows a label end and is closed on the next line.
// RU: Скрипты с именованной меткой, пробелами и `}` после метки: форма `<метка> <имя>}<текст>;<запись>`, прямая запись
// RU: после конца метки, блок, закрытый после метки с концом на CR, VT или FF, и блок, где запись идет после конца метки,
// RU: а блок закрыт на следующей строке.
const HIDDEN_NAMED: readonly string[] = PREFIXES.flatMap((prefix) =>
  LABELS.flatMap((label) =>
    BLANKS.flatMap((blank) =>
      NAMED.flatMap((name) => {
        const head = `${label}${blank}${name}`;
        return [
          ...TEXTS.flatMap((text) =>
            WRITERS.map((writer) => `${prefix}${head}}${text};${writer}`),
          ),
          ...LABEL_ENDS.flatMap((end) =>
            DIRECT_WRITERS.map((writer) => `${prefix}${head}${end}${writer}`),
          ),
          ...SPACES.flatMap((space) =>
            TEXTS.flatMap((text) =>
              WRITERS.map(
                (writer) => `${prefix}1{${head}${space}}${text};${writer}`,
              ),
            ),
          ),
          ...[" ", "\t", ";", "\n", ...SPACES].flatMap((end) =>
            DIRECT_WRITERS.map(
              (writer) => `${prefix}1{${head}${end}${writer}\n}`,
            ),
          ),
        ];
      }),
    ),
  ),
);

// EN: Scripts that only print under every reading of where a label ends: no reading of any label end reaches a write
// EN: or run command.
// RU: Скрипты, которые только печатают при любом прочтении конца метки: ни одно прочтение конца метки не доходит до
// RU: команды записи или запуска.
const PRINT_ONLY = [
  ":a;N;$!ba;p",
  "b end;p",
  "b}a;p",
  "t}i;p",
  ":}c;=",
  ":x\rp",
  ":x\vp",
  ":x\fp",
  "b end\r;p",
  "t\tend\v;p",
  ":loop\fN;$!bloop\vp",
  "/x/{b end};p",
  "/x/{b end\r};p",
  "/x/{t end\f};p",
  "1{:a\rN;ba\r}",
  "/x/{b end };p",
] as const;

// EN: Argument lists of the read rule `sed -n <script>`: without and with an input file, and with `-e`.
// RU: Списки аргументов правила чтения `sed -n <скрипт>`: без входного файла и с ним и с `-e`.
const readCalls = (script: string): string[][] => [
  ["-n", script],
  ["-n", script, "src/x.ts"],
  ["-n", "-e", script, "src/x.ts"],
];

// EN: Visible form of a script with its control characters escaped, for failure messages.
// RU: Видимая форма скрипта с экранированными управляющими символами для сообщений об ошибке.
const shown = (script: string): string => JSON.stringify(script);

describe("sed-label-whitespace#AC-1: sed labels ended by CR, VT or FF", () => {
  it("f-0ebf1edd39f9 reports a write or run after a label ended by CR, VT or FF under every reading", () => {
    // EN: Arrange: the cross product of prefix, label, name, space character and text command or direct writer.
    // RU: Подготовка: декартово произведение префикса, метки, имени, пробельного символа и текстовой команды или
    // RU: прямой записи.
    expect(HIDDEN_AFTER_SPACE).toHaveLength(
      PREFIXES.length *
        LABELS.length *
        NAMES.length *
        SPACES.length *
        (TEXTS.length * WRITERS.length + DIRECT_WRITERS.length),
    );

    // EN: Act: check every script.
    // RU: Действие: проверить каждый скрипт.
    const missed = HIDDEN_AFTER_SPACE.filter(
      (script) => sedScriptProblem(script) === null,
    ).map(shown);

    // EN: Assert: every script is a problem.
    // RU: Проверка: каждый скрипт - проблема.
    expect(missed).toEqual([]);
  });

  it("f-0ebf1edd39f9 f-e85a0b50b3c9 reports the same scripts through the sed read rule", () => {
    // EN: Act: the read rule `sed -n <script>`, with and without an input file, and with `-e`.
    // RU: Действие: правило чтения `sed -n <скрипт>` с входным файлом и без него и с `-e`.
    const missed = HIDDEN_AFTER_SPACE.flatMap((script) =>
      readCalls(script)
        .filter((args) => sedReadProblem(args) === null)
        .map((args) => shown(args.join(" "))),
    );

    // EN: Assert: every call is denied.
    // RU: Проверка: каждый вызов запрещен.
    expect(missed).toEqual([]);
  });

  it("f-e85a0b50b3c9 reports the trigger scripts of a worker sed call with a raw CR, VT or FF", () => {
    // EN: Act: each trigger script alone and through the read rule.
    // RU: Действие: каждый скрипт-триггер сам по себе и через правило чтения.
    const missedScripts = TRIGGERS.filter(
      (script) => sedScriptProblem(script) === null,
    ).map(shown);
    const missedCalls = TRIGGERS.flatMap((script) =>
      readCalls(script)
        .filter((args) => sedReadProblem(args) === null)
        .map((args) => shown(args.join(" "))),
    );

    // EN: Assert: every trigger is a problem and every call is denied.
    // RU: Проверка: каждый триггер - проблема, каждый вызов запрещен.
    expect(missedScripts).toEqual([]);
    expect(missedCalls).toEqual([]);
  });

  it("f-0ebf1edd39f9 property: any label ended by CR, VT or FF before a text command or a writer is a problem", () => {
    // EN: Arrange: generators of every part of the script; names use letters and digits only.
    // RU: Подготовка: генераторы каждой части скрипта; имена состоят только из букв и цифр.
    const parts = fc.record({
      prefix: fc.constantFrom(...PREFIXES),
      label: fc.constantFrom(...LABELS),
      name: fc.stringMatching(/^[a-z0-9]{0,6}$/),
      space: fc.constantFrom(...SPACES),
      text: fc.constantFrom(...TEXTS),
      writer: fc.constantFrom(...WRITERS),
      direct: fc.constantFrom(...DIRECT_WRITERS),
    });

    // EN: Scripts of one generated case that are not reported: the text form and the direct form.
    // RU: Скрипты одного сгенерированного случая, о которых не сообщается: форма с текстом и прямая форма.
    const missedOf = (part: {
      prefix: string;
      label: string;
      name: string;
      space: string;
      text: string;
      writer: string;
      direct: string;
    }): string[] => {
      const head = `${part.prefix}${part.label}${part.name}${part.space}`;
      return [`${head}${part.text};${part.writer}`, `${head}${part.direct}`]
        .filter((script) => sedScriptProblem(script) === null)
        .map(shown);
    };

    // EN: Act: run the property without throwing; a case holds when none of its scripts is missed.
    // RU: Действие: выполнить свойство без исключений; случай выполняется, если ни один его скрипт не пропущен.
    const result = fc.check(
      fc.property(parts, (part) => missedOf(part).length === 0),
      { numRuns: 200 },
    );

    // EN: Assert: no counterexample; on failure the missed scripts of the counterexample are shown.
    // RU: Проверка: контрпримера нет; при ошибке показываются пропущенные скрипты контрпримера.
    const counterexample = result.counterexample?.[0];
    expect(
      counterexample === undefined ? [] : missedOf(counterexample),
    ).toEqual([]);
    expect(result.failed).toBe(false);
  });
});

describe("sed-label-whitespace#AC-2: named sed labels followed by blanks and a closing brace", () => {
  it("f-72362571037b reports a write or run after a named label and allows scripts that only print", () => {
    // EN: Act: check every script with a named label and every print-only script.
    // RU: Действие: проверить каждый скрипт с именованной меткой и каждый скрипт только печати.
    const missed = HIDDEN_NAMED.filter(
      (script) => sedScriptProblem(script) === null,
    ).map(shown);
    const blocked = PRINT_ONLY.filter(
      (script) => sedScriptProblem(script) !== null,
    ).map(shown);

    // EN: Assert: no print-only script is a problem, every write or run is found.
    // RU: Проверка: ни один скрипт только печати не является проблемой, каждая запись или запуск найдены.
    expect(blocked).toEqual([]);
    expect(missed).toEqual([]);
  });

  it("f-72362571037b reports the same scripts through the sed read rule and allows print-only calls", () => {
    // EN: Act: the read rule `sed -n <script>` for every script.
    // RU: Действие: правило чтения `sed -n <скрипт>` для каждого скрипта.
    const missed = HIDDEN_NAMED.flatMap((script) =>
      readCalls(script)
        .filter((args) => sedReadProblem(args) === null)
        .map((args) => shown(args.join(" "))),
    );
    const blocked = PRINT_ONLY.flatMap((script) =>
      readCalls(script)
        .filter((args) => sedReadProblem(args) !== null)
        .map((args) => shown(args.join(" "))),
    );

    // EN: Assert: every print-only call is allowed, every write or run is denied.
    // RU: Проверка: каждый вызов только печати разрешен, каждая запись или запуск запрещены.
    expect(blocked).toEqual([]);
    expect(missed).toEqual([]);
  });

  it("f-72362571037b property: a named label before a print command is allowed and before a writer is a problem", () => {
    // EN: Arrange: a named label with blanks, ended by a space character or `;`, or by `}` closing a block, followed by
    // EN: a print command or by a writer.
    // RU: Подготовка: именованная метка с пробелами, закончившаяся пробельным символом или `;` либо `}`, закрывающей
    // RU: блок, за которой идет команда печати или запись.
    const parts = fc.record({
      prefix: fc.constantFrom(...PREFIXES),
      label: fc.constantFrom(...LABELS),
      blank: fc.constantFrom(...BLANKS),
      name: fc.stringMatching(/^[a-z][a-z0-9]{0,5}$/),
      end: fc.constantFrom(" ", "\t", ";", "\n", "\r", "\v", "\f", "}"),
      print: fc.constantFrom("p", "=", "N;P;D", "$!N", "x;G"),
      writer: fc.constantFrom(...DIRECT_WRITERS),
    });
    const script = (
      part: {
        prefix: string;
        label: string;
        blank: string;
        name: string;
        end: string;
      },
      tail: string,
    ): string => {
      const head = `${part.label}${part.blank}${part.name}`;
      return part.end === "}"
        ? `${part.prefix}1{${head}};${tail}`
        : `${part.prefix}${head}${part.end}${tail}`;
    };

    // EN: Wrong decisions of one generated case: a print form that is a problem, a writer form that is not.
    // RU: Неверные решения одного сгенерированного случая: форма печати, ставшая проблемой, и форма записи, не ставшая.
    const wrongOf = (part: {
      prefix: string;
      label: string;
      blank: string;
      name: string;
      end: string;
      print: string;
      writer: string;
    }): string[] => {
      const printing = script(part, part.print);
      const writing = script(part, part.writer);
      return [
        ...(sedScriptProblem(printing) === null
          ? []
          : [`print-only blocked: ${shown(printing)}`]),
        ...(sedScriptProblem(writing) === null
          ? [`writer missed: ${shown(writing)}`]
          : []),
      ];
    };

    // EN: Act: run the property without throwing; a case holds when it has no wrong decision.
    // RU: Действие: выполнить свойство без исключений; случай выполняется, если в нем нет неверного решения.
    const result = fc.check(
      fc.property(parts, (part) => wrongOf(part).length === 0),
      { numRuns: 200 },
    );

    // EN: Assert: no counterexample; on failure the wrong decisions of the counterexample are shown.
    // RU: Проверка: контрпримера нет; при ошибке показываются неверные решения контрпримера.
    const counterexample = result.counterexample?.[0];
    expect(counterexample === undefined ? [] : wrongOf(counterexample)).toEqual(
      [],
    );
    expect(result.failed).toBe(false);
  });
});
