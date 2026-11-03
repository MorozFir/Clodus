// EN: Story guard-high-findings-fix, criterion AC-1 (finding f-b2cca47e5002): a `b`, `t`, `T` or `:` label followed by
// EN: `}`, a text command (`a`, `i`, `c`), `;` and a write or run command hides that command when the label is read as
// EN: ending at `}`; GNU sed ends the label at a blank or `;`, so the write runs. The worker read rule must report such
// EN: a script under every reading of where the label ends, and scripts that only print stay allowed.
// RU: История guard-high-findings-fix, критерий AC-1 (замечание f-b2cca47e5002): метка `b`, `t`, `T` или `:`, за которой
// RU: следуют `}`, текстовая команда (`a`, `i`, `c`), `;` и команда записи или запуска, скрывает эту команду, если метка
// RU: читается как заканчивающаяся на `}`; GNU sed заканчивает метку на пробеле или `;`, поэтому запись выполняется.
// RU: Правило чтения рабочего должно сообщать о таком скрипте при любом прочтении конца метки, а скрипты, которые только
// RU: печатают, остаются разрешенными.
import { describe, expect, it } from "vitest";
import { sedReadProblem, sedScriptProblem } from "./worker-read-forms.js";

// EN: Label and branch commands whose label may end at `}`.
// RU: Команды метки и перехода, чья метка может закончиться на `}`.
const LABELS = ["b", "t", "T", ":"] as const;

// EN: Text commands that, under the reading "the label ends at `}`", would swallow the rest of the line.
// RU: Текстовые команды, которые при прочтении "метка заканчивается на `}`" поглотили бы остаток строки.
const TEXTS = ["a", "i", "c"] as const;

// EN: Commands that write a file or run a program.
// RU: Команды, которые пишут файл или запускают программу.
const WRITERS = ["w f", "W f", "e ls", "s/x/y/w f"] as const;

// EN: Commands placed before the label; the label command is not always the first one of the script.
// RU: Команды перед меткой; команда метки не всегда первая в скрипте.
const PREFIXES = ["", "p;", "1d;"] as const;

// EN: Every script `<prefix><label>}<text>;<writer>` of the cross product.
// RU: Каждый скрипт `<префикс><метка>}<текст>;<запись>` декартова произведения.
const HIDDEN_WRITES: readonly string[] = PREFIXES.flatMap((prefix) =>
  LABELS.flatMap((label) =>
    TEXTS.flatMap((text) =>
      WRITERS.map((writer) => `${prefix}${label}}${text};${writer}`),
    ),
  ),
);

// EN: Scripts that only print under every reading of where a label ends.
// RU: Скрипты, которые только печатают при любом прочтении конца метки.
const PRINT_ONLY = [
  "b}a;p",
  "t}i;p",
  ":}c;=",
  "/x/{b};p",
  "/x/{t};p",
  ":a;N;ba",
  ":a;N;$!ba;p",
] as const;

describe("guard-high-findings-fix#AC-1: sed labels followed by a closing brace and a text command", () => {
  it("f-b2cca47e5002 reports a write after a label ended at a closing brace and a text command", () => {
    // EN: Arrange: the cross product of label, text command and writer, and the scripts that only print.
    // RU: Подготовка: декартово произведение метки, текстовой команды и записи и скрипты, которые только печатают.
    expect(HIDDEN_WRITES).toHaveLength(
      PREFIXES.length * LABELS.length * TEXTS.length * WRITERS.length,
    );

    // EN: Act and assert: every hidden write is a problem, every print-only script is not.
    // RU: Действие и проверка: каждая скрытая запись - проблема, каждый скрипт только печати - нет.
    const missed = HIDDEN_WRITES.filter(
      (script) => sedScriptProblem(script) === null,
    );
    expect(missed).toEqual([]);
    for (const script of PRINT_ONLY) {
      expect(sedScriptProblem(script), script).toBeNull();
    }
  });

  it("f-b2cca47e5002 reports the same scripts through the sed read rule", () => {
    // EN: Act: the read rule `sed -n <script>`, with and without an input file, and with `-e`.
    // RU: Действие: правило чтения `sed -n <скрипт>` с входным файлом и без него и с `-e`.
    const missed = HIDDEN_WRITES.flatMap((script) =>
      [
        ["-n", script],
        ["-n", script, "src/x.ts"],
        ["-n", "-e", script, "src/x.ts"],
      ]
        .filter((args) => sedReadProblem(args) === null)
        .map((args) => args.join(" ")),
    );

    // EN: Assert: every call is denied while print-only calls stay allowed.
    // RU: Проверка: каждый вызов запрещен, а вызовы только печати остаются разрешенными.
    expect(missed).toEqual([]);
    for (const script of PRINT_ONLY) {
      expect(sedReadProblem(["-n", script]), script).toBeNull();
      expect(sedReadProblem(["-n", script, "src/x.ts"]), script).toBeNull();
    }
  });
});
