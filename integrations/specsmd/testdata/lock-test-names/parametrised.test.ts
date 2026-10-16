// EN: Fixture for the runner-listed names: parametrised and generated tests (globals come from the fixture config).
// RU: Фикстура имен из списка средства запуска: параметризованные и генерируемые тесты (глобальные функции задает конфигурация фикстуры).
import { writeFileSync } from "node:fs";

const table = [
  { name: "alpha", n: 1 },
  { name: "beta", n: 2 },
];

describe.each(table)("$name case", ({ n }) => {
  it("works", () => {
    expect(n).toBeGreaterThan(0);
  });
});

it.each([1, 2])("adds %i", (x) => {
  expect(x).toBeGreaterThan(0);
});

test.each([
  ["a", 1],
  ["b", 2],
])("pair %s", (_label, x) => {
  expect(x).toBeGreaterThan(0);
});

for (const x of ["p", "q"]) {
  it(`title ${x}`, () => {
    expect(x).toBeTruthy();
  });
}

it("repeated", () => {});
it("repeated", () => {});

it("writes a marker when executed", () => {
  writeFileSync("executed.marker", "ran");
});
