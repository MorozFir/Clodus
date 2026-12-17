// EN: Story check-config-protected (AC-4): the MR/PR description lists the check configuration changes of the topic.
// RU: История check-config-protected (AC-4): описание MR/PR перечисляет изменения конфигурации проверок ветки topic.
import { rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import type { Change } from "../messages/changes.js";
import {
  INTENT_ID,
  MERGE_REQUEST_PATH,
  completeTopic,
  makeDeliveryEnv,
  runGitCli,
  writeAndCommit,
  type DeliveryEnv,
} from "../test-helpers.js";
import {
  composeMergeRequest,
  readMergeRequestFile,
} from "./pull-request-file.js";

afterEach(cleanupTempDirs);

const HEADING = "## Check configuration changes";

// EN: Text of the section up to the next heading; empty when the body has no such section.
// RU: Текст раздела до следующего заголовка; пусто, если раздела нет.
function sectionOf(body: string): string {
  const start = body.indexOf(`${HEADING}\n`);
  return start === -1
    ? ""
    : (body.slice(start + HEADING.length).split("\n## ")[0] ?? "");
}

async function finishBody(env: DeliveryEnv): Promise<string> {
  const run = await runGitCli(
    env.topicDir,
    ["intent", "finish", INTENT_ID],
    {},
    env.deps,
  );
  expect(run.code, run.out + run.err).toBe(0);
  const file = await readMergeRequestFile(
    join(env.topicDir, MERGE_REQUEST_PATH),
  );
  return file.body;
}

describe("check configuration changes in the MR/PR description", () => {
  it("AC-4 intent finish lists added, modified and deleted check configuration", async () => {
    const env = makeDeliveryEnv({
      files: { ".golangci.yml": "base\n", "eslint.config.js": "base\n" },
    });
    completeTopic(env);
    rmSync(join(env.topicDir, "eslint.config.js"));
    writeAndCommit(env.topicDir, {
      ".golangci.yml": "changed\n",
      "web/tsconfig.json": "{}\n",
    });
    const section = sectionOf(await finishBody(env));
    for (const path of [
      ".golangci.yml",
      "eslint.config.js",
      "web/tsconfig.json",
    ]) {
      expect(section).toContain(path);
    }
    expect(section).not.toContain("src/feature.ts");
  });

  it("AC-4 the section is kept in a condensed body and absent without such changes", () => {
    const code: Change[] = Array.from({ length: 40 }, (_, index) => ({
      kind: "A",
      path: `src/core/file-${String(index)}.ts`,
    }));
    const compose = (changes: Change[]) =>
      composeMergeRequest({
        scope: INTENT_ID,
        source: "feature/demo",
        target: "dev",
        breaking: [],
        verification: [],
        changes,
        limits: { bodyMaxLength: 600, moduleFilesThreshold: 5 },
      });
    const condensed = compose([...code, { kind: "M", path: "tsconfig.json" }]);
    expect(condensed.condensed).toBe(true);
    expect(condensed.body.length).toBeLessThanOrEqual(600);
    expect(sectionOf(condensed.body)).toContain("tsconfig.json");
    expect(compose(code).body).not.toContain(HEADING);
  });
});
