// EN: Tests of finding f-b2ff9320ab87: a lock warning is one line in the JSON result and in the text output.
// RU: Тесты замечания f-b2ff9320ab87: предупреждение блокировки занимает одну строку в JSON-результате и в текстовом выводе.
// EN: The text lines `warning: <message>` are compared with the JSON warnings message by message (finding f-a47582b08ad0).
// RU: Текстовые строки `warning: <сообщение>` сравниваются с предупреждениями JSON сообщение за сообщением (замечание f-a47582b08ad0).
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, PACKAGE_ROOT } from "../../shared/test-helpers.js";
import { BOLT, failing, Project, T_ONE, T_TWO } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const MULTILINE = join(
  PACKAGE_ROOT,
  "testdata",
  "lock-test-names",
  "fail-multiline.mjs",
);
const RED_OK = [
  failing("splits by heading", "AssertionError: expected 1 to be 2"),
  failing("joins parts", "NotImplementedError: joins"),
];

// EN: Brings the project to a passed red gate with a list command that fails with a multi-line output.
// RU: Доводит проект до пройденных красных ворот с командой перечня, которая падает с многострочным выводом.
async function redPassedWithFailingList(project: Project): Promise<void> {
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
      [process.execPath, MULTILINE, "{out}"];
  });
}

describe("lock command warnings", () => {
  it("a multi-line list failure prints one warning line per warning", async () => {
    const jsonProject = new Project();
    await redPassedWithFailingList(jsonProject);
    const json = await jsonProject.run("lock", "--bolt", BOLT);
    expect(json.code).toBe(0);
    const warnings = json.json["warnings"] as string[];
    expect(warnings.length).toBeGreaterThan(0);
    for (const message of warnings) {
      expect(message).not.toMatch(/[\r\n]/);
    }
    expect(warnings.join(" ")).toContain("tail-line-one");
    expect(warnings.join(" ")).toContain("tail-line-three");

    const textProject = new Project();
    await redPassedWithFailingList(textProject);
    const text = await textProject.runPlain("lock", "--bolt", BOLT);
    expect(text.code).toBe(0);
    const lines = text.stdout.split("\n").filter((line) => line !== "");
    const warningLines = lines.filter((line) => line.startsWith("warning: "));
    expect(warningLines).toEqual(
      warnings.map((message) => `warning: ${message}`),
    );
    expect(lines.filter((line) => line.includes("tail-line-"))).toEqual(
      lines.filter(
        (line) => line.includes("tail-line-") && line.startsWith("warning: "),
      ),
    );
    expect(lines.some((line) => line.startsWith("forged-status"))).toBe(false);
  });
});
