// EN: Findings that bolt git-skill-wiring-ordinal-cleanup-87d7fac1 deferred: scripts, skills and project instructions.
// RU: Замечания, отложенные болтом git-skill-wiring-ordinal-cleanup-87d7fac1: скрипты, навыки и инструкции проекта.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import {
  REPOSITORY_ROOT,
  cleanupTempDirs,
  makeTempDir,
} from "../src/shared/test-helpers.js";

const FLOW = join(REPOSITORY_ROOT, ".specsmd", "aidlc");
const SCRIPTS = join(FLOW, "scripts");
const INTENT = "rag-indexing-0a1b2c3d";
const UNIT = "indexer-core";
const STORY = "chunk-markdown-files";
const BOLT = "indexer-core-chunking-0a1b2c3d";

afterEach(() => {
  cleanupTempDirs();
});

function readFlow(relative: string): string {
  return readFileSync(join(FLOW, relative), "utf8");
}

function put(root: string, relative: string, content: string): string {
  const full = join(root, relative);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
  return full;
}

function runScript(
  cwd: string,
  script: string,
  args: string[],
): { status: number | null; output: string } {
  const result = spawnSync("node", [join(SCRIPTS, script), ...args], {
    cwd,
    encoding: "utf8",
  });
  return { status: result.status, output: result.stdout + result.stderr };
}

function frontmatterId(file: string): string | undefined {
  const match = /^id: (.+)$/m.exec(readFileSync(file, "utf8"));
  return match?.[1]?.trim();
}

function boltText(id: string, stories: string[]): string {
  const list = stories.map((story) => `  - ${story}\n`).join("");
  return `---\nid: ${id}\nunit: ${UNIT}\nintent: ${INTENT}\nstatus: in-progress\nstories:\n${list}---\n\n# Bolt\n`;
}

function storyText(id: string): string {
  return `---\nid: ${id}\nunit: ${UNIT}\nintent: ${INTENT}\nstatus: draft\nimplemented: false\n---\n\n# Story\n`;
}

// EN: Text between two markers; empty when the start marker is absent.
// RU: Текст между двумя маркерами; пусто, когда начальный маркер отсутствует.
function between(text: string, start: string, end: string): string {
  const from = text.indexOf(start);
  if (from < 0) {
    return "";
  }
  const to = text.indexOf(end, from + start.length);
  return to < 0 ? text.slice(from) : text.slice(from, to);
}

describe("deferred findings of the ordinal cleanup", () => {
  test("CLAUDE.md section 3 builds work branches with one trailing intent id", () => {
    const claude = readFileSync(join(REPOSITORY_ROOT, "CLAUDE.md"), "utf8");
    const section = between(claude, "## 3. ", "## 4. ");
    expect(section.length, "section 3").toBeGreaterThan(0);
    expect(section).toContain(
      "`<type>/<name>--<stage>[--<bolt-segment>]--<intent-id>`",
    );
    expect(section).not.toContain("[--<bolt-id>]");
    expect(section).toMatch(/<bolt-segment>[^\n]*without the intent hash/);

    const examples = section
      .split("\n")
      .map((line) =>
        /^\s*- `((?:feature|fix|hotfix)\/[^`]+--[^`]+)`\s*$/.exec(line),
      )
      .filter((match): match is RegExpExecArray => match !== null)
      .map((match) => match[1] ?? "");
    expect(examples.length, "example branches").toBeGreaterThanOrEqual(3);
    for (const example of examples) {
      // EN: The hash appears once, at the end, as part of the hashed intent id.
      // RU: Хеш встречается один раз, в конце, в составе intent id с хешем.
      expect(example, example).toMatch(
        /--[a-z0-9]+(?:-[a-z0-9]+)*-[0-9a-f]{8}$/,
      );
      expect(example.match(/-[0-9a-f]{8}(?![0-9a-z])/g)?.length, example).toBe(
        1,
      );
    }
  });

  test("story-create shows no counter-derived story id", () => {
    const text = readFlow("skills/inception/story-create.md");
    expect(text.match(/\b[A-Z]{2,}-\d{3}\b/g) ?? []).toEqual([]);
    expect(text).toContain("{story-slug}");
  });

  test("artifact-validator --fix does not write a rejected name into the id", () => {
    const root = makeTempDir("aidlc-fix-");
    const stories = `memory-bank/intents/${INTENT}/units/${UNIT}/stories`;
    const ordinalStory = put(
      root,
      `${stories}/001-login.md`,
      storyText("login"),
    );
    const upperStory = put(
      root,
      `${stories}/Bad_Story.md`,
      storyText("other-story"),
    );
    const validStory = put(
      root,
      `${stories}/valid-story.md`,
      storyText("wrong-id"),
    );
    const ordinalBolt = put(
      root,
      "memory-bank/bolts/001-login/bolt.md",
      boltText("login-first-0a1b2c3d", []),
    );
    const upperBolt = put(
      root,
      "memory-bank/bolts/Bad_Bolt/bolt.md",
      boltText("login-second-0a1b2c3d", []),
    );
    const validBolt = put(
      root,
      "memory-bank/bolts/indexer-core-valid-0a1b2c3d/bolt.md",
      boltText("indexer-core-other-0a1b2c3d", []),
    );

    runScript(root, "artifact-validator.cjs", ["--fix"]);

    expect(frontmatterId(ordinalStory)).not.toBe("001-login");
    expect(frontmatterId(upperStory)).not.toBe("Bad_Story");
    expect(frontmatterId(ordinalBolt)).not.toBe("001-login");
    expect(frontmatterId(upperBolt)).not.toBe("Bad_Bolt");
    // EN: Names that pass the rules are still fixed.
    // RU: Имена, прошедшие правила, по-прежнему исправляются.
    expect(frontmatterId(validStory)).toBe("valid-story");
    expect(frontmatterId(validBolt)).toBe("indexer-core-valid-0a1b2c3d");
  });

  test("artifact-validator --fix exits non-zero while unfixable errors remain", () => {
    const unfixable: Record<string, (root: string) => void> = {
      "ordinal intent folder": (root) => {
        put(root, "memory-bank/intents/001-name/requirements.md", "# R\n");
      },
      "ordinal bolt folder": (root) => {
        put(
          root,
          "memory-bank/bolts/016-login/bolt.md",
          boltText("016-login", []),
        );
      },
      "bolt.story-exists": (root) => {
        put(
          root,
          `memory-bank/bolts/${BOLT}/bolt.md`,
          boltText(BOLT, ["absent-story"]),
        );
        put(
          root,
          `memory-bank/intents/${INTENT}/units/${UNIT}/unit-brief.md`,
          `---\nunit: ${UNIT}\nintent: ${INTENT}\nstatus: draft\n---\n`,
        );
      },
      "bolt.unit-exists": (root) => {
        put(root, `memory-bank/bolts/${BOLT}/bolt.md`, boltText(BOLT, []));
      },
    };
    for (const [label, build] of Object.entries(unfixable)) {
      const root = makeTempDir("aidlc-fix-");
      build(root);
      const result = runScript(root, "artifact-validator.cjs", ["--fix"]);
      expect(result.status, label).not.toBe(0);
    }

    // EN: Only fixable errors: --fix repairs them and exits 0.
    // RU: Только исправимые ошибки: --fix исправляет их и завершается с кодом 0.
    const root = makeTempDir("aidlc-fix-");
    const story = put(
      root,
      `memory-bank/intents/${INTENT}/units/${UNIT}/stories/${STORY}.md`,
      storyText("wrong-id"),
    );
    const result = runScript(root, "artifact-validator.cjs", ["--fix"]);
    expect(result.status).toBe(0);
    expect(frontmatterId(story)).toBe(STORY);
  });

  test("artifact-validator --fix exits non-zero for every ordinal intent folder", () => {
    const folders = ["0-a", "001-a", "016-x", "123-name", "99999-zz"];
    for (const folder of folders) {
      const root = makeTempDir("aidlc-fix-");
      put(root, `memory-bank/intents/${folder}/requirements.md`, "# R\n");
      const result = runScript(root, "artifact-validator.cjs", ["--fix"]);
      expect(result.status, folder).not.toBe(0);
    }
  });

  test("bolt-complete writes nothing when a story file is missing", () => {
    const root = makeTempDir("aidlc-complete-");
    const bolt = put(
      root,
      `memory-bank/bolts/${BOLT}/bolt.md`,
      boltText(BOLT, ["missing-story"]),
    );
    put(
      root,
      `memory-bank/intents/${INTENT}/units/${UNIT}/unit-brief.md`,
      `---\nunit: ${UNIT}\nintent: ${INTENT}\nstatus: in-progress\n---\n`,
    );
    const before = readFileSync(bolt, "utf8");

    const first = runScript(root, "bolt-complete.cjs", [BOLT]);
    expect(first.status).toBe(1);
    expect(readFileSync(bolt, "utf8")).toBe(before);
    expect(readFileSync(bolt, "utf8")).toMatch(/^status: in-progress$/m);

    // EN: After the story file appears, a rerun completes the bolt.
    // RU: После появления файла истории повторный запуск завершает болт.
    put(
      root,
      `memory-bank/intents/${INTENT}/units/${UNIT}/stories/missing-story.md`,
      storyText("missing-story"),
    );
    const rerun = runScript(root, "bolt-complete.cjs", [BOLT]);
    expect(rerun.status).toBe(0);
    expect(readFileSync(bolt, "utf8")).toMatch(/^status: complete$/m);
  });

  test("worked examples of bolt-template and bolt-replan use hashed bolt ids", () => {
    const template = readFlow("templates/construction/bolt-template.md");
    const example = template.slice(template.indexOf("## Example"));
    expect(example.length).toBeGreaterThan(20);
    const replan = readFlow("skills/construction/bolt-replan.md");
    const unhashed =
      /auth-service-(?:foundation|flows|hardening|extensions)(?!-[0-9a-f]{8}(?![0-9a-z]))/g;
    expect(example.match(unhashed) ?? [], "bolt-template example").toEqual([]);
    expect(replan.match(unhashed) ?? [], "bolt-replan").toEqual([]);
    expect(example).toMatch(/^id: [a-z0-9]+(?:-[a-z0-9]+)*-[0-9a-f]{8}$/m);
    expect(example).toMatch(/^intent: [a-z0-9]+(?:-[a-z0-9]+)*-[0-9a-f]{8}$/m);
    expect(replan).toMatch(
      /memory-bank\/bolts\/[a-z0-9-]+-[0-9a-f]{8}\/bolt\.md/,
    );
  });

  test("id check calls show kind and id options", () => {
    const claude = readFileSync(join(REPOSITORY_ROOT, "CLAUDE.md"), "utf8");
    const files: Record<string, string> = {
      "intent-create": readFlow("skills/inception/intent-create.md"),
      "bolt-plan": readFlow("skills/inception/bolt-plan.md"),
      units: readFlow("skills/inception/units.md"),
      "story-create": readFlow("skills/inception/story-create.md"),
      "CLAUDE.md section 4": between(claude, "## 4. ", "## 5. "),
    };
    for (const [label, text] of Object.entries(files)) {
      const calls = text
        .split("\n")
        .filter((line) => line.includes("aidlc-git id check"));
      expect(calls.length, `${label}: id check calls`).toBeGreaterThan(0);
      for (const call of calls) {
        expect(call, label).toMatch(/aidlc-git id check --kind \S+ --id \S+/);
      }
    }
    expect(files["intent-create"]).toMatch(
      /aidlc-git id check --kind intent --id \S+/,
    );
    expect(files["units"]).toMatch(
      /aidlc-git id check --kind unit --id \S+ --intent \S+/,
    );
    expect(files["story-create"]).toMatch(
      /aidlc-git id check --kind story --id \S+ --intent \S+ --unit \S+/,
    );
    expect(files["bolt-plan"]).toMatch(
      /aidlc-git id check --kind bolt --id \S+ --intent \S+/,
    );
    const section4 = files["CLAUDE.md section 4"] ?? "";
    for (const kind of ["intent", "unit", "story", "bolt"]) {
      expect(section4, `section 4: kind ${kind}`).toMatch(
        new RegExp(`aidlc-git id check --kind ${kind} --id \\S+`),
      );
    }
  });

  test("bolt-complete rejects dot-only and non-slug bolt ids", () => {
    for (const id of [".", "..", "Bad_Id"]) {
      const root = makeTempDir("aidlc-complete-");
      const file = put(
        root,
        `memory-bank/bolts/${id}/bolt.md`,
        boltText(id, []),
      );
      const before = readFileSync(file, "utf8");
      const result = runScript(root, "bolt-complete.cjs", [id]);
      expect(result.status, id).not.toBe(0);
      expect(readFileSync(file, "utf8"), id).toBe(before);
    }
  });

  test("bolt-complete rejects every table id that is not a kebab-case slug", () => {
    const ids = [
      "UPPER",
      "a b",
      "-x",
      "x-",
      "1-x",
      "016",
      "a_b",
      "a..b",
      "A-b",
      "x--y",
    ];
    for (const id of ids) {
      const root = makeTempDir("aidlc-complete-");
      const file = put(
        root,
        `memory-bank/bolts/${id}/bolt.md`,
        boltText(id, []),
      );
      const before = readFileSync(file, "utf8");
      const result = runScript(root, "bolt-complete.cjs", [id]);
      expect(result.status, id).not.toBe(0);
      expect(readFileSync(file, "utf8"), id).toBe(before);
    }
  });

  test("bolt-plan keeps the requires_bolts and enables_bolts check", () => {
    const text = readFlow("skills/inception/bolt-plan.md");
    const step = between(
      text,
      "2. **Determine Bolt ID**",
      "3. **Create Directory",
    );
    expect(step.length, "Determine Bolt ID").toBeGreaterThan(0);
    expect(step).toMatch(/aidlc-git id check --kind bolt/);
    const lines = step
      .split("\n")
      .filter(
        (line) =>
          /check/i.test(line) &&
          line.includes("requires_bolts") &&
          line.includes("enables_bolts") &&
          /existing bolts/i.test(line),
      );
    expect(lines.length).toBeGreaterThan(0);
  });
});
