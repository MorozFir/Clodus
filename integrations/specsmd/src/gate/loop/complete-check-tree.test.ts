// EN: complete-check compares the whole work tree with the reviewed tree of the last green gate (integration defect 1).
// RU: complete-check сравнивает весь рабочий каталог с проверенным деревом последних зеленых ворот (дефект интеграции 1).
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import { BOLT, Project } from "./test-helpers.js";

afterEach(cleanupTempDirs);

async function reportingProject(): Promise<Project> {
  const project = new Project();
  await project.toVerifying();
  project.writeAllRoles(1);
  await project.must("ingest", "--bolt", BOLT, "--round", "1");
  await project.must("tally", "--bolt", BOLT, "--round", "1");
  await project.must("decide", "--bolt", BOLT);
  await project.must("render", "--bolt", BOLT);
  return project;
}

const approve = (project: Project) =>
  project.must(
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "report",
    "--approved-by",
    "hana",
  );

describe("complete-check reviewed tree", () => {
  it("is not invalidated by documents written after green under memory-bank/", async () => {
    const project = await reportingProject();
    project.write({
      [`memory-bank/bolts/${BOLT}/vc-04-verification-report.md`]: "report\n",
      "memory-bank/intents/i/units/u/construction-log.md": "log\n",
    });
    await approve(project);
    expect((await project.run("complete-check", "--bolt", BOLT)).code).toBe(0);
  });

  it("fails with a tree mismatch when a file outside production and test globs changed after green", async () => {
    const project = await reportingProject();
    project.write({ "README.md": "changed after green\n" });
    await approve(project);
    const check = await project.run("complete-check", "--bolt", BOLT);
    expect(check.code).toBe(3);
    expect(JSON.stringify(check.json)).toMatch(/tree mismatch/);
  });

  it("fails when production code changed after green", async () => {
    const project = await reportingProject();
    project.write({ "src/x.ts": "export const x = 99;\n" });
    await approve(project);
    expect((await project.run("complete-check", "--bolt", BOLT)).code).toBe(3);
  });
});
