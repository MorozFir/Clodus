// EN: Repro tests of f-57a9a81a9067 (deferred-findings-git-cli EC-12): git ends a `+++` header with a TAB when the name
// EN: contains a space, also for a C-quoted name; the scan has to decode the path and scan the lines under it.
// RU: Репро-тесты f-57a9a81a9067 (deferred-findings-git-cli EC-12): git завершает заголовок `+++` символом TAB, если имя
// RU: содержит пробел, в том числе для имени в C-кавычках; сканирование должно декодировать путь и проверять строки.
import { describe, expect, it } from "vitest";
import { scanForbiddenPatterns } from "./checks.js";

const hit = ["Gener", "ated by a tool"].join("");
const pattern = ["[Gg]enerated", " (with|by)"].join("");

function diffOf(header: string): string {
  return [
    `diff --git "a/x" ${header}`,
    "new file mode 100644",
    "--- /dev/null",
    `+++ ${header}\t`,
    "@@ -0,0 +1 @@",
    `+${hit}`,
    "",
  ].join("\n");
}

describe("scanForbiddenPatterns quoted header followed by a tab", () => {
  it("deferred-findings-git-cli#EC-12 f-57a9a81a9067 a quoted header path with a space and a trailing tab is scanned under the decoded path", () => {
    const header = String.raw`"b/docs/en/say \"hi\" now.md"`;
    expect(scanForbiddenPatterns(diffOf(header), [pattern])).toEqual([
      expect.objectContaining({
        path: 'docs/en/say "hi" now.md',
        line: 1,
        check: "pattern",
      }),
    ]);
  });

  it("deferred-findings-git-cli#EC-12 f-57a9a81a9067 a quoted header path without a space and with a trailing tab is scanned under the decoded path", () => {
    const header = String.raw`"b/docs/en/say\"hi\".md"`;
    expect(scanForbiddenPatterns(diffOf(header), [pattern])).toEqual([
      expect.objectContaining({
        path: 'docs/en/say"hi".md',
        line: 1,
        check: "pattern",
      }),
    ]);
  });
});
