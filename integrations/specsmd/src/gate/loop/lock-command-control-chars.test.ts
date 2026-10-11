// EN: Repro test of finding f-3f4f0914f0d2: control characters of the list command output stay out of the warning.
// RU: Тест воспроизведения замечания f-3f4f0914f0d2: управляющие символы вывода команды перечня не попадают в предупреждение.
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, PACKAGE_ROOT } from "../../shared/test-helpers.js";
import { BOLT, failing, Project, T_ONE, T_TWO } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const CONTROL = join(
  PACKAGE_ROOT,
  "testdata",
  "lock-test-names",
  "fail-control.mjs",
);
const RED_OK = [
  failing("splits by heading", "AssertionError: expected 1 to be 2"),
  failing("joins parts", "NotImplementedError: joins"),
];

// EN: C0 (except none), DEL, C1 and the Unicode line and paragraph separators.
// RU: C0 (без исключений), DEL, C1 и разделители строк и абзацев Unicode.
function controlCharsOf(text: string, allowNewline: boolean): string[] {
  const found: string[] = [];
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (allowNewline && code === 0x0a) {
      continue;
    }
    if (
      code <= 0x1f ||
      (code >= 0x7f && code <= 0x9f) ||
      code === 0x2028 ||
      code === 0x2029
    ) {
      found.push(`U+${code.toString(16).padStart(4, "0")}`);
    }
  }
  return found;
}

async function redPassedWithControlList(project: Project): Promise<void> {
  await project.must("init", "--bolt", BOLT);
  await project.must(
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "plan",
    "--approved-by",
    "hana",
  );
  await project.must("phase", "--bolt", BOLT, "--set", "test-authoring");
  project.writeTests(["splits by heading", "joins parts"]);
  project.writePlan(
    `criteria:\n  "s#AC-1": { tests: ["${T_ONE}"] }\n  "s#AC-2": { tests: ["${T_TWO}"] }`,
  );
  project.setTests(RED_OK, 1);
  project.commitAll("tests and plan");
  await project.must("red", "--bolt", BOLT);
  project.patchState((state) => {
    (state.config.profile_config.commands as Record<string, unknown>)["list"] =
      [process.execPath, CONTROL, "{out}"];
  });
}

describe("lock command warnings with control characters", () => {
  it("a list failure with terminal control characters prints warnings without them", async () => {
    const jsonProject = new Project();
    await redPassedWithControlList(jsonProject);
    const json = await jsonProject.run("lock", "--bolt", BOLT);
    expect(json.code).toBe(0);
    const warnings = json.json["warnings"] as string[];
    const joined = warnings.join(" ");
    for (const word of [
      "one",
      "two",
      "three",
      "four",
      "five",
      "six",
      "seven",
    ]) {
      expect(joined).toContain(`word-${word}`);
    }
    for (const message of warnings) {
      expect(controlCharsOf(message, false)).toEqual([]);
    }

    const textProject = new Project();
    await redPassedWithControlList(textProject);
    const text = await textProject.runPlain("lock", "--bolt", BOLT);
    expect(text.code).toBe(0);
    expect(controlCharsOf(text.stdout, true)).toEqual([]);
    const lines = text.stdout.split("\n").filter((line) => line !== "");
    expect(lines.filter((line) => line.includes("word-"))).toEqual(
      lines.filter(
        (line) => line.includes("word-") && line.startsWith("warning: "),
      ),
    );
  });
});
