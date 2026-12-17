// EN: Failing tests named in the output of a test or coverage command (story coverage-failure-names-test).
// RU: Упавшие тесты, названные в выводе команды тестов или покрытия (история coverage-failure-names-test).

/**
 * EN: One failing test: the file (vitest) or package (Go, empty when the output names none) and the test name.
 * RU: Один упавший тест: файл (vitest) или пакет (Go, пусто, если вывод его не называет) и имя теста.
 */
export interface FailingTest {
  readonly file: string;
  readonly name: string;
}

// EN: Lines longer than this are not read: no real test name is that long, and the patterns stay cheap on hostile input.
// RU: Более длинные строки не читаются: настоящее имя теста не бывает таким длинным, а шаблоны остаются дешевыми на
// RU: враждебном вводе.
const MAX_LINE_LENGTH = 4096;

// EN: Color sequences of a terminal (`ESC [ ... m`), removed before matching.
// RU: Цветовые последовательности терминала (`ESC [ ... m`), удаляемые перед сопоставлением.
const ESCAPE = String.fromCharCode(27);
const ANSI_COLOR = new RegExp(`${ESCAPE}\\[[0-9;]*m`, "g");

// EN: vitest: ` FAIL  [|project| ]<file> > <test path>`; the file is one token without blanks.
// RU: vitest: ` FAIL  [|project| ]<file> > <test path>`; файл - одна лексема без пробелов.
const VITEST_FAIL = /^\s*FAIL\s+(?:\|[^|\s]*\|\s+)?(\S+) > (.+)$/;

// EN: Go: `--- FAIL: <name> (<duration>)`, indented for subtests; Go test names contain no blanks.
// RU: Go: `--- FAIL: <name> (<duration>)`, с отступом для подтестов; имена тестов Go не содержат пробелов.
const GO_TEST_FAIL = /^\s*--- FAIL: (\S+)(?: \([^()]*\))?\s*$/;

// EN: Go: `FAIL<TAB><package><TAB><duration>` at the start of the line closes the tests of one package.
// RU: Go: `FAIL<TAB><package><TAB><duration>` в начале строки завершает тесты одного пакета.
const GO_PACKAGE_FAIL = /^FAIL\s+(\S+)/;

/**
 * EN: Extracts `{ file, name }` pairs from vitest lines `FAIL  <file> > <test path>` and Go lines `--- FAIL: <name>`
 * EN: (file = the package of the following `FAIL <package>` line); output without such lines gives an empty list.
 * EN: Pairs are kept in output order without repeats.
 * RU: Извлекает пары `{ file, name }` из строк vitest `FAIL  <file> > <test path>` и строк Go `--- FAIL: <name>`
 * RU: (file = пакет следующей строки `FAIL <package>`); вывод без таких строк дает пустой список.
 * RU: Пары сохраняются в порядке вывода без повторов.
 */
export function parseFailingTests(output: string): FailingTest[] {
  const found: FailingTest[] = [];
  const seen = new Set<string>();
  const add = (file: string, name: string): void => {
    const key = `${file}\u0000${name}`;
    if (!seen.has(key)) {
      seen.add(key);
      found.push({ file, name });
    }
  };
  // EN: Go test names waiting for the package line that follows them.
  // RU: Имена тестов Go, ожидающие следующей за ними строки пакета.
  let pending: string[] = [];
  for (const raw of output.split("\n")) {
    if (raw.length > MAX_LINE_LENGTH || !raw.includes("FAIL")) {
      continue;
    }
    const line = raw.replace(ANSI_COLOR, "").replace(/\r$/, "");
    const vitest = VITEST_FAIL.exec(line);
    if (vitest !== null) {
      const name = (vitest[2] ?? "").trim();
      if (name !== "") {
        add(vitest[1] ?? "", name);
      }
      continue;
    }
    const goTest = GO_TEST_FAIL.exec(line);
    if (goTest !== null) {
      pending.push(goTest[1] ?? "");
      continue;
    }
    const goPackage = GO_PACKAGE_FAIL.exec(line);
    if (goPackage !== null) {
      for (const name of pending) {
        add(goPackage[1] ?? "", name);
      }
      pending = [];
    }
  }
  for (const name of pending) {
    add("", name);
  }
  return found;
}
