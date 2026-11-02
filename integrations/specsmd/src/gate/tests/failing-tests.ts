// EN: Failing tests named in the output of a test or coverage command (story coverage-failure-names-test).
// RU: Упавшие тесты, названные в выводе команды тестов или покрытия (история coverage-failure-names-test).
import { NotImplementedError } from "./go-subtests.js";

/**
 * EN: One failing test: the file (vitest) or package (Go, empty when the output names none) and the test name.
 * RU: Один упавший тест: файл (vitest) или пакет (Go, пусто, если вывод его не называет) и имя теста.
 */
export interface FailingTest {
  readonly file: string;
  readonly name: string;
}

/**
 * EN: Extracts `{ file, name }` pairs from vitest lines `FAIL  <file> > <test path>` and Go lines `--- FAIL: <name>`
 * EN: (file = the package of the following `FAIL <package>` line); output without such lines gives an empty list.
 * RU: Извлекает пары `{ file, name }` из строк vitest `FAIL  <file> > <test path>` и строк Go `--- FAIL: <name>`
 * RU: (file = пакет следующей строки `FAIL <package>`); вывод без таких строк дает пустой список.
 */
export function parseFailingTests(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- EN: stub parameter; RU: параметр заглушки
  _output: string,
): FailingTest[] {
  throw new NotImplementedError("parseFailingTests");
}
