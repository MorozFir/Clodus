// EN: Tests of the MR/PR file (prepare-and-publish-pr AC-1, EC-1): paths, title and body, format and round trip.
// RU: Тесты файла MR/PR (prepare-and-publish-pr AC-1, EC-1): пути, заголовок и тело, формат и круговое преобразование.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { FrontmatterDocument } from "../../shared/frontmatter.js";
import { cleanupTempDirs, makeTempDir } from "../../shared/test-helpers.js";
import { renderChangeList, type Change } from "../messages/changes.js";
import { assertProperty, mergeRequestText } from "../test-helpers.js";
import {
  composeMergeRequest,
  mergeRequestPath,
  readMergeRequestFile,
  writeMergeRequestFile,
  type MergeRequestFile,
  type MergeRequestLimits,
} from "./pull-request-file.js";

afterEach(cleanupTempDirs);

const CHANGES: Change[] = [
  { kind: "A", path: "docs/en/guide.md" },
  { kind: "M", path: "integrations/x/src/a.ts" },
  { kind: "D", path: "old.txt" },
];

describe("mergeRequestPath", () => {
  it("prepare-and-publish-pr EC-1 the topic file is merge-request.md in the intent directory", () => {
    expect(mergeRequestPath({ kind: "topic", intent: "alpha-1a2b3c4d" })).toBe(
      "memory-bank/intents/alpha-1a2b3c4d/merge-request.md",
    );
  });

  it("prepare-and-publish-pr EC-1 a release has one file per target below memory-bank/releases/<version>", () => {
    expect(
      mergeRequestPath({ kind: "release", version: "1.2.0", target: "main" }),
    ).toBe("memory-bank/releases/1.2.0/to-main.md");
    expect(
      mergeRequestPath({ kind: "release", version: "1.2.0", target: "dev" }),
    ).toBe("memory-bank/releases/1.2.0/to-dev.md");
  });

  it("prepare-and-publish-pr EC-1 a hotfix has one file per target below memory-bank/hotfixes/<name>", () => {
    expect(
      mergeRequestPath({ kind: "hotfix", name: "login-fix", target: "main" }),
    ).toBe("memory-bank/hotfixes/login-fix/to-main.md");
    expect(
      mergeRequestPath({ kind: "hotfix", name: "login-fix", target: "dev" }),
    ).toBe("memory-bank/hotfixes/login-fix/to-dev.md");
  });
});

describe("composeMergeRequest", () => {
  it("prepare-and-publish-pr EC-1 the title is merge(<scope>): merge <source> into <target>", () => {
    const { title } = composeMergeRequest({
      scope: "alpha-1a2b3c4d",
      source: "feature/demo",
      target: "dev",
      breaking: [],
      verification: [],
      changes: CHANGES,
    });
    expect(title).toBe("merge(alpha-1a2b3c4d): merge feature/demo into dev");
  });

  it("prepare-and-publish-pr EC-1 the scope of a release is release-<version> and of a hotfix hotfix-<name>", () => {
    const release = composeMergeRequest({
      scope: "release-1.2.0",
      source: "release/1.2.0",
      target: "main",
      breaking: [],
      verification: [],
      changes: CHANGES,
    });
    expect(release.title).toBe(
      "merge(release-1.2.0): merge release/1.2.0 into main",
    );
    const hotfix = composeMergeRequest({
      scope: "hotfix-login-fix",
      source: "hotfix/login-fix",
      target: "dev",
      breaking: [],
      verification: [],
      changes: CHANGES,
    });
    expect(hotfix.title).toBe(
      "merge(hotfix-login-fix): merge hotfix/login-fix into dev",
    );
  });

  it("prepare-and-publish-pr EC-1 the body has the sections Summary, Changes per module, Breaking changes and Verification in this order", () => {
    const { body } = composeMergeRequest({
      scope: "alpha-1a2b3c4d",
      source: "feature/demo",
      target: "dev",
      summary: "Adds the guide.",
      breaking: ["Option --old is removed"],
      verification: ["Ran the unit tests", "Opened the guide"],
      changes: CHANGES,
    });
    const headings = body.split("\n").filter((line) => line.startsWith("## "));
    expect(headings).toEqual([
      "## Summary",
      "## Changes per module",
      "## Breaking changes",
      "## Verification",
    ]);
    expect(body).toContain("## Summary\n\nAdds the guide.\n");
    expect(body).toContain(
      `## Changes per module\n\n${renderChangeList(CHANGES)}\n`,
    );
    expect(body).toContain(
      "## Breaking changes\n\n- Option --old is removed\n",
    );
    expect(body).toContain(
      "## Verification\n\n- Ran the unit tests\n- Opened the guide\n",
    );
    expect(body.endsWith("\n")).toBe(true);
  });

  it("prepare-and-publish-pr EC-1 without a summary the Summary section states the merge and empty sections are None.", () => {
    const { body } = composeMergeRequest({
      scope: "alpha-1a2b3c4d",
      source: "feature/demo",
      target: "dev",
      breaking: [],
      verification: [],
      changes: [],
    });
    expect(body).toContain("## Summary\n\nMerge feature/demo into dev.\n");
    expect(body).toContain("## Changes per module\n\nNone.\n");
    expect(body).toContain("## Breaking changes\n\nNone.\n");
    expect(body).toContain("## Verification\n\nNone.\n");
  });
});

describe("writeMergeRequestFile and readMergeRequestFile", () => {
  it("prepare-and-publish-pr EC-1 the file is Markdown with the frontmatter schema, source, target and title and the body after it", async () => {
    const dir = makeTempDir("aidlc-mr-");
    const path = join(dir, "memory-bank", "intents", "x", "merge-request.md");
    const file: MergeRequestFile = {
      source: "feature/demo",
      target: "dev",
      title: "merge(x): merge feature/demo into dev",
      body: "## Summary\n\nText.\n",
    };
    await writeMergeRequestFile(path, file);
    const text = readFileSync(path, "utf8");
    expect(text.startsWith("---\n")).toBe(true);
    const document = FrontmatterDocument.parse(text);
    expect(document.get("schema")).toBe("aidlc-merge-request/v1");
    expect(document.get("source")).toBe("feature/demo");
    expect(document.get("target")).toBe("dev");
    expect(document.get("title")).toBe(file.title);
    expect(document.get("tag")).toBeUndefined();
    expect(text.endsWith("\n\n## Summary\n\nText.\n")).toBe(true);
  });

  it("prepare-and-publish-pr EC-1 the optional tag is written when it is given", async () => {
    const dir = makeTempDir("aidlc-mr-");
    const path = join(dir, "to-main.md");
    await writeMergeRequestFile(path, {
      source: "release/1.2.0",
      target: "main",
      title: "merge(release-1.2.0): merge release/1.2.0 into main",
      body: "Body.\n",
      tag: "v1.2.0",
    });
    expect(
      FrontmatterDocument.parse(readFileSync(path, "utf8")).get("tag"),
    ).toBe("v1.2.0");
    expect((await readMergeRequestFile(path)).tag).toBe("v1.2.0");
  });

  it("prepare-and-publish-pr EC-2 an existing file is replaced", async () => {
    const dir = makeTempDir("aidlc-mr-");
    const path = join(dir, "merge-request.md");
    writeFileSync(path, "old content\n");
    const file: MergeRequestFile = {
      source: "feature/demo",
      target: "dev",
      title: "merge(x): merge feature/demo into dev",
      body: "New.\n",
    };
    await writeMergeRequestFile(path, file);
    expect(await readMergeRequestFile(path)).toEqual(file);
  });

  it("prepare-and-publish-pr EC-1 a hand-written file is read into source, target, title, tag and body", async () => {
    const dir = makeTempDir("aidlc-mr-");
    const path = join(dir, "to-dev.md");
    writeFileSync(
      path,
      mergeRequestText({
        source: "hotfix/x",
        target: "dev",
        title: "merge(hotfix-x): merge hotfix/x into dev",
        body: "## Summary\n\nFix.\n",
        tag: "v1.2.1",
      }),
    );
    expect(await readMergeRequestFile(path)).toEqual({
      source: "hotfix/x",
      target: "dev",
      title: "merge(hotfix-x): merge hotfix/x into dev",
      body: "## Summary\n\nFix.\n",
      tag: "v1.2.1",
    });
  });

  it("prepare-and-publish-pr EC-3 a missing file is refused with exit 3 naming the path", async () => {
    const dir = makeTempDir("aidlc-mr-");
    const path = join(dir, "missing.md");
    await expect(readMergeRequestFile(path)).rejects.toMatchObject({
      exitCode: 3,
      message: expect.stringContaining(path) as string,
    });
  });

  it("prepare-and-publish-pr EC-3 a file with another schema is refused with exit 3", async () => {
    const dir = makeTempDir("aidlc-mr-");
    const path = join(dir, "other.md");
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      path,
      "---\nschema: something-else/v1\nsource: a\ntarget: b\ntitle: t\n---\n\nBody\n",
    );
    await expect(readMergeRequestFile(path)).rejects.toMatchObject({
      exitCode: 3,
      message: expect.stringContaining("schema") as string,
    });
  });

  it("prepare-and-publish-pr EC-1 a body with a line of three dashes is read back unchanged", async () => {
    const dir = makeTempDir("aidlc-mr-");
    const path = join(dir, "dash.md");
    const file: MergeRequestFile = {
      source: "feature/demo",
      target: "dev",
      title: "merge(x): merge feature/demo into dev",
      body: "before\n---\nafter: still body\n",
    };
    await writeMergeRequestFile(path, file);
    expect(await readMergeRequestFile(path)).toEqual(file);
  });

  it("prepare-and-publish-pr EC-1 property: reading a written file returns the same title, body, source and target", async () => {
    const line = fc.string({ maxLength: 30 });
    await assertProperty(
      fc.asyncProperty(
        fc.string({ minLength: 1, maxLength: 60 }),
        fc.array(line, { maxLength: 6 }).map((lines) => lines.join("\n")),
        fc.constantFrom("feature/demo", "release/1.2.0", "hotfix/x"),
        fc.constantFrom("main", "dev"),
        fc.option(fc.constantFrom("v1.2.0", "v0.0.1"), { nil: undefined }),
        async (title, body, source, target, tag) => {
          const dir = makeTempDir("aidlc-mr-");
          const path = join(dir, "nested", "file.md");
          const file: MergeRequestFile = {
            source,
            target,
            title,
            body,
            ...(tag === undefined ? {} : { tag }),
          };
          await writeMergeRequestFile(path, file);
          expect(existsSync(path)).toBe(true);
          expect(await readMergeRequestFile(path)).toEqual(file);
        },
      ),
      { numRuns: 40 },
    );
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// EN: Tests of story merge-request-size-limit (AC-1..AC-3): condensation of a body above the limit, the full per-file
// EN: list in the merge request file and the bound of the body length.
// RU: Тесты истории merge-request-size-limit (AC-1..AC-3): сжатие тела выше предела, полный список файлов в файле
// RU: merge request и ограничение длины тела.
// ---------------------------------------------------------------------------------------------------------------------

const SCOPE = "alpha-1a2b3c4d";
const SUMMARY = "Adds the indexer.";
const BREAKING = ["Option --old is removed"];
const VERIFICATION = ["Ran the unit tests"];
const KIND_CYCLE = ["A", "M", "D", "T"] as const;

interface BodyText {
  readonly scope?: string;
  readonly summary?: string;
}

// EN: Body without a size limit: the four sections with the full change list (the text of prepare-and-publish-pr).
// RU: Тело без ограничения размера: четыре раздела с полным списком изменений (текст prepare-and-publish-pr).
function fullBody(changes: readonly Change[], text: BodyText = {}): string {
  const list = renderChangeList(changes);
  const bulletList = (items: readonly string[]): string =>
    items.length === 0 ? "None." : items.map((item) => `- ${item}`).join("\n");
  return `${[
    `## Summary\n\n${text.summary ?? SUMMARY}`,
    `## Changes per module\n\n${list === "" ? "None." : list}`,
    `## Breaking changes\n\n${bulletList(BREAKING)}`,
    `## Verification\n\n${bulletList(VERIFICATION)}`,
  ].join("\n\n")}\n`;
}

function compose(
  changes: readonly Change[],
  limits?: MergeRequestLimits,
  text: BodyText = {},
): ReturnType<typeof composeMergeRequest> {
  return composeMergeRequest({
    scope: text.scope ?? SCOPE,
    source: "feature/demo",
    target: "dev",
    summary: text.summary ?? SUMMARY,
    breaking: BREAKING,
    verification: VERIFICATION,
    changes,
    ...(limits === undefined ? {} : { limits }),
  });
}

// EN: Text of the section "Changes per module" of a body.
// RU: Текст раздела "Changes per module" тела.
function changesSection(body: string): string {
  const start = body.indexOf("## Changes per module\n\n");
  const end = body.indexOf("\n\n## Breaking changes");
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  return body.slice(start + "## Changes per module\n\n".length, end);
}

// EN: The summary, breaking and verification sections stay as written when the changes section is condensed.
// RU: Разделы summary, breaking и verification сохраняются при сжатии раздела изменений.
function expectFixedSections(body: string, summary = SUMMARY): void {
  expect(
    body.startsWith(`## Summary\n\n${summary}\n\n## Changes per module\n\n`),
  ).toBe(true);
  expect(
    body.endsWith(
      "\n\n## Breaking changes\n\n- Option --old is removed\n\n## Verification\n\n- Ran the unit tests\n",
    ),
  ).toBe(true);
}

// EN: `count` changes below `module`, kinds cycling through A, M, D, T unless `kinds` is given.
// RU: `count` изменений внутри `module`, виды по кругу A, M, D, T, если `kinds` не задан.
function series(
  module: string,
  count: number,
  kinds: readonly Change["kind"][] = KIND_CYCLE,
): Change[] {
  return Array.from({ length: count }, (_, index) => ({
    kind: kinds[index % kinds.length] ?? "M",
    path: `${module}/file-${String(index).padStart(4, "0")}.ts`,
  }));
}

const filesOf = (changes: readonly Change[]): string[] =>
  changes.map((change) => `${change.kind} ${change.path}`);

describe("merge request size limit: condensation of the body", () => {
  it("merge-request-size-limit#AC-1 a body of exactly the limit is unchanged and not condensed, a limit one character shorter condenses it within the limit", () => {
    const changes = series("src/core", 30);
    const expected = fullBody(changes);
    const atLimit = compose(changes, {
      bodyMaxLength: expected.length,
      moduleFilesThreshold: 20,
    });
    expect(atLimit.body).toBe(expected);
    expect(atLimit.condensed).toBe(false);
    expect(atLimit.files).toBeUndefined();
    const below = compose(changes, {
      bodyMaxLength: expected.length - 1,
      moduleFilesThreshold: 20,
    });
    expect(below.condensed).toBe(true);
    expect(below.body.length).toBeLessThanOrEqual(expected.length - 1);
    expect(below.body).not.toBe(expected);
    expectFixedSections(below.body);
  });

  it("merge-request-size-limit#AC-1 without limits the defaults 65536 characters and 20 files apply at 65536 and 65537 characters", () => {
    const changes = [
      ...series("pkg/huge", 1500),
      ...series("pkg/edge", 20, ["M"]),
      ...series("pkg/over", 21),
    ];
    const base = fullBody(changes, { summary: "x" }).length;
    const exact = "x".repeat(65536 - base + 1);
    const expected = fullBody(changes, { summary: exact });
    expect(expected.length).toBe(65536);
    const atLimit = compose(changes, undefined, { summary: exact });
    expect(atLimit.body).toBe(expected);
    expect(atLimit.condensed).toBe(false);
    const above = compose(changes, undefined, { summary: `${exact}x` });
    expect(above.condensed).toBe(true);
    expect(above.body.length).toBeLessThanOrEqual(65536);
    expectFixedSections(above.body, `${exact}x`);
    const lines = changesSection(above.body).split("\n");
    expect(lines).toContain("pkg/huge: A 375, M 375, D 375, T 375");
    expect(lines).toContain("pkg/over: A 6, M 5, D 5, T 5");
    expect(lines).toContain("pkg/edge:");
    for (const change of series("pkg/edge", 20, ["M"])) {
      expect(lines).toContain(`  M ${change.path}`);
    }
    expect(above.body).not.toContain("pkg/huge/");
    expect(above.body).not.toContain("pkg/over/");
  });

  it("merge-request-size-limit#AC-1 a module above the threshold is listed as counts per status, a module of exactly the threshold keeps its file list", () => {
    const changes: Change[] = [
      { kind: "A", path: "docs/en/guide.md" },
      ...series("src/big", 5, ["A", "A", "M", "D", "T"]),
      ...series("src/small", 4),
    ];
    const expected = fullBody(changes);
    const result = compose(changes, {
      bodyMaxLength: expected.length - 1,
      moduleFilesThreshold: 4,
    });
    expect(result.condensed).toBe(true);
    expect(result.body.length).toBeLessThanOrEqual(expected.length - 1);
    expectFixedSections(result.body);
    const lines = changesSection(result.body).split("\n");
    expect(lines).toContain("src/big: A 2, M 1, D 1, T 1");
    expect(result.body).not.toContain("src/big/");
    expect(lines).toContain("src/small:");
    for (const change of series("src/small", 4)) {
      expect(lines).toContain(`  ${change.kind} ${change.path}`);
    }
    expect(lines).toContain("docs/en:");
    expect(lines).toContain("  A docs/en/guide.md");
  });

  it("merge-request-size-limit#AC-1 when counts of the large modules are not enough every module is listed as counts per status", () => {
    const changes = Array.from({ length: 12 }, (_, index) =>
      series(`lib/m${String(index).padStart(2, "0")}`, 4),
    ).flat();
    const expected = fullBody(changes);
    const result = compose(changes, {
      bodyMaxLength: expected.length - 1,
      moduleFilesThreshold: 20,
    });
    expect(result.condensed).toBe(true);
    expect(result.body.length).toBeLessThanOrEqual(expected.length - 1);
    expectFixedSections(result.body);
    const lines = changesSection(result.body).split("\n");
    for (let index = 0; index < 12; index += 1) {
      expect(lines).toContain(
        `lib/m${String(index).padStart(2, "0")}: A 1, M 1, D 1, T 1`,
      );
    }
    expect(result.body).not.toMatch(/lib\/m\d\d\/file-/);
  });

  it("merge-request-size-limit#AC-1 memory-bank bolts and intents outside the intent are one summary line, own bolt and intent files stay per file", () => {
    const changes: Change[] = [
      { kind: "A", path: "src/core/index.ts" },
      { kind: "A", path: "memory-bank/bolts/core-chunking-1a2b3c4d/bolt.md" },
      { kind: "M", path: "memory-bank/intents/alpha-1a2b3c4d/requirements.md" },
      { kind: "A", path: "memory-bank/bolts/other-work-5e6f7a8b/bolt.md" },
      {
        kind: "A",
        path: "memory-bank/bolts/other-work-5e6f7a8b/vc-01-plan.md",
      },
      { kind: "M", path: "memory-bank/bolts/zeta-old-01a2b3c4d/bolt.md" },
      { kind: "M", path: "memory-bank/intents/beta-5e6f7a8b/requirements.md" },
      {
        kind: "D",
        path: "memory-bank/intents/beta-5e6f7a8b/units/x/unit-brief.md",
      },
      { kind: "A", path: "memory-bank/intents/alpha-1a2b3c4d-old/notes.md" },
      { kind: "M", path: "memory-bank/standards/coding-standards.md" },
    ];
    const expected = fullBody(changes);
    const result = compose(changes, {
      bodyMaxLength: expected.length - 1,
      moduleFilesThreshold: 1000,
    });
    expect(result.condensed).toBe(true);
    expect(result.body.length).toBeLessThanOrEqual(expected.length - 1);
    expectFixedSections(result.body);
    const lines = changesSection(result.body).split("\n");
    expect(lines).toContain(
      "memory-bank bolts and intents outside alpha-1a2b3c4d: 6 files (A 3, M 2, D 1)",
    );
    expect(lines).toContain(
      "  A memory-bank/bolts/core-chunking-1a2b3c4d/bolt.md",
    );
    expect(lines).toContain(
      "  M memory-bank/intents/alpha-1a2b3c4d/requirements.md",
    );
    expect(lines).toContain("  M memory-bank/standards/coding-standards.md");
    expect(lines).toContain("  A src/core/index.ts");
    for (const foreign of [
      "other-work-5e6f7a8b",
      "zeta-old-01a2b3c4d",
      "beta-5e6f7a8b",
      "alpha-1a2b3c4d-old",
    ]) {
      expect(result.body).not.toContain(foreign);
    }
  });

  it.each(["release-1.2.0", "hotfix-login-fix"])(
    "merge-request-size-limit#AC-1 the scope %s without a hash owns no bolt and no intent",
    (scope) => {
      const changes: Change[] = [
        { kind: "A", path: "src/a.ts" },
        { kind: "A", path: "memory-bank/bolts/core-chunking-1a2b3c4d/bolt.md" },
        { kind: "M", path: "memory-bank/bolts/core-other-1a2b3c4d/bolt.md" },
        {
          kind: "M",
          path: "memory-bank/intents/alpha-1a2b3c4d/requirements.md",
        },
        {
          kind: "D",
          path: "memory-bank/intents/alpha-1a2b3c4d/units/core/unit-brief.md",
        },
      ];
      const expected = fullBody(changes, { scope });
      const result = compose(
        changes,
        { bodyMaxLength: expected.length - 1, moduleFilesThreshold: 1000 },
        { scope },
      );
      expect(result.condensed).toBe(true);
      expect(result.body.length).toBeLessThanOrEqual(expected.length - 1);
      const lines = changesSection(result.body).split("\n");
      expect(lines).toContain(
        `memory-bank bolts and intents outside ${scope}: 4 files (A 1, M 2, D 1)`,
      );
      expect(lines).toContain("  A src/a.ts");
      expect(result.body).not.toContain("1a2b3c4d");
    },
  );

  it("merge-request-size-limit#AC-1 a legacy intent without a hash owns its intent directory and no bolt", () => {
    const scope = "verification-agents";
    const changes: Change[] = [
      { kind: "A", path: "memory-bank/bolts/verifier-agents-workers/bolt.md" },
      { kind: "M", path: "memory-bank/bolts/verifier-agents-core/bolt.md" },
      { kind: "D", path: "memory-bank/bolts/core-chunking-1a2b3c4d/bolt.md" },
      {
        kind: "M",
        path: "memory-bank/intents/verification-agents/requirements.md",
      },
      { kind: "M", path: "memory-bank/intents/other-intent/requirements.md" },
    ];
    const expected = fullBody(changes, { scope });
    const result = compose(
      changes,
      { bodyMaxLength: expected.length - 1, moduleFilesThreshold: 1000 },
      { scope },
    );
    expect(result.condensed).toBe(true);
    expect(result.body.length).toBeLessThanOrEqual(expected.length - 1);
    const lines = changesSection(result.body).split("\n");
    expect(lines).toContain(
      "memory-bank bolts and intents outside verification-agents: 4 files (A 1, M 2, D 1)",
    );
    expect(lines).toContain(
      "  M memory-bank/intents/verification-agents/requirements.md",
    );
    expect(result.body).not.toContain("memory-bank/bolts/");
    expect(result.body).not.toContain("other-intent");
  });
});

describe("merge request size limit: bound of the body", () => {
  it("merge-request-size-limit#AC-3 when the counts of every module exceed the limit the changes section is one total line", () => {
    const changes = Array.from({ length: 60 }, (_, index) =>
      series(`lib/m${String(index).padStart(2, "0")}`, 4),
    ).flat();
    const limit = fullBody([]).length + 200;
    const result = compose(changes, {
      bodyMaxLength: limit,
      moduleFilesThreshold: 20,
    });
    expect(result.condensed).toBe(true);
    expect(result.body.length).toBeLessThanOrEqual(limit);
    expectFixedSections(result.body);
    const section = changesSection(result.body);
    expect(section).not.toContain("\n");
    expect(section).not.toContain("lib/");
    expect(section).toContain("240");
  });

  it("merge-request-size-limit#AC-3 summary text alone above the limit is refused with exit 3 naming the limit", () => {
    const summary = "S".repeat(2000);
    expect(() =>
      compose(
        series("src/core", 3),
        { bodyMaxLength: 1500, moduleFilesThreshold: 20 },
        { summary },
      ),
    ).toThrow(
      expect.objectContaining({
        exitCode: 3,
        message: expect.stringContaining("1500") as string,
      }) as Error,
    );
  });

  it("merge-request-size-limit#AC-3 the length is counted in UTF-16 code units", () => {
    const changes = series("src/\u{1d538}\u{1d539}", 30).map((change) => ({
      ...change,
      path: change.path.replace("file", "\u{1d53b}\u{1d53c}"),
    }));
    const expected = fullBody(changes);
    const atLimit = compose(changes, {
      bodyMaxLength: expected.length,
      moduleFilesThreshold: 20,
    });
    expect(atLimit.condensed).toBe(false);
    expect(atLimit.body).toBe(expected);
    const below = compose(changes, {
      bodyMaxLength: expected.length - 1,
      moduleFilesThreshold: 20,
    });
    expect(below.condensed).toBe(true);
    expect(below.body.length).toBeLessThanOrEqual(expected.length - 1);
  });

  it("merge-request-size-limit#AC-3 property: for any file list and any limit not below the text without changes the body never exceeds the limit", async () => {
    const segment = fc.oneof(
      fc.constantFrom(
        "src",
        "docs",
        "memory-bank",
        "bolts",
        "intents",
        "alpha-1a2b3c4d",
        "core-x-1a2b3c4d",
        "other-5e6f7a8b",
        "a.ts",
        "\u{1d538}\u{1d539}.md",
        "line\nbreak",
        "ünï",
      ),
      fc.string({ unit: "binary-ascii", minLength: 1, maxLength: 8 }),
    );
    const change = fc.record({
      kind: fc.constantFrom("A", "M", "D", "T", "U", "X") as fc.Arbitrary<
        Change["kind"]
      >,
      path: fc
        .array(segment, { minLength: 1, maxLength: 5 })
        .map((parts) => parts.join("/")),
    });
    const minimum = fullBody([]).length + 256;
    await assertProperty(
      fc.property(
        fc.array(change, { maxLength: 300 }),
        fc.nat({ max: 4000 }),
        fc.integer({ min: 1, max: 30 }),
        (changes, extra, threshold) => {
          const limit = minimum + extra;
          const full = fullBody(changes);
          const result = compose(changes, {
            bodyMaxLength: limit,
            moduleFilesThreshold: threshold,
          });
          expect(result.body.length).toBeLessThanOrEqual(limit);
          expect(result.condensed).toBe(full.length > limit);
          if (full.length <= limit) {
            expect(result.body).toBe(full);
          } else {
            expectFixedSections(result.body);
          }
        },
      ),
      { numRuns: 80 },
    );
  });
});

describe("merge request size limit: full per-file list in the file", () => {
  it("merge-request-size-limit#AC-2 the written file holds the full list in files in diff order and the condensed body, reading returns both, and a body within the limit has no files", async () => {
    const changes: Change[] = [
      { kind: "M", path: "src/zeta/z.ts" },
      ...series("src/big", 30),
      { kind: "A", path: "docs/en/guide.md" },
      { kind: "D", path: "README.md" },
    ];
    const expected = fullBody(changes);
    const composed = compose(changes, {
      bodyMaxLength: expected.length - 1,
      moduleFilesThreshold: 20,
    });
    expect(composed.condensed).toBe(true);
    expect(composed.files).toEqual(filesOf(changes));
    const dir = makeTempDir("aidlc-mr-");
    const path = join(dir, "memory-bank", "intents", SCOPE, "merge-request.md");
    const file: MergeRequestFile = {
      source: "feature/demo",
      target: "dev",
      title: composed.title,
      body: composed.body,
      ...(composed.files === undefined ? {} : { files: composed.files }),
    };
    await writeMergeRequestFile(path, file);
    const text = readFileSync(path, "utf8");
    const document = FrontmatterDocument.parse(text);
    expect(document.get("files")).toEqual(filesOf(changes));
    expect(text.endsWith(`\n\n${composed.body}`)).toBe(true);
    expect(await readMergeRequestFile(path)).toEqual({
      source: "feature/demo",
      target: "dev",
      title: composed.title,
      body: composed.body,
      files: filesOf(changes),
    });
    // EN: The same changes within the limit: no files key, the body holds the full list.
    // RU: Те же изменения в пределах лимита: ключа files нет, тело содержит полный список.
    const within = compose(changes, {
      bodyMaxLength: expected.length,
      moduleFilesThreshold: 20,
    });
    expect(within.files).toBeUndefined();
    expect(within.body).toBe(expected);
    const plainPath = join(dir, "plain.md");
    await writeMergeRequestFile(plainPath, {
      source: "feature/demo",
      target: "dev",
      title: within.title,
      body: within.body,
    });
    expect(
      FrontmatterDocument.parse(readFileSync(plainPath, "utf8")).get("files"),
    ).toBeUndefined();
    expect("files" in (await readMergeRequestFile(plainPath))).toBe(false);
  });

  it("merge-request-size-limit#AC-2 property: written files of any text are read back unchanged and in order", async () => {
    const entry = fc.oneof(
      fc.string({ unit: "binary-ascii", minLength: 1, maxLength: 40 }),
      fc.constantFrom(
        "A ---",
        "M - item",
        "D key: value",
        "T #comment",
        "A \u{1d538}/ü.md",
        'M "quoted"',
      ),
    );
    await assertProperty(
      fc.asyncProperty(
        fc.array(entry, { minLength: 1, maxLength: 30 }),
        async (files) => {
          const dir = makeTempDir("aidlc-mr-");
          const path = join(dir, "file.md");
          const file: MergeRequestFile = {
            source: "feature/demo",
            target: "dev",
            title: "merge(x): merge feature/demo into dev",
            body: "## Summary\n\nText.\n",
            files,
          };
          await writeMergeRequestFile(path, file);
          expect(
            FrontmatterDocument.parse(readFileSync(path, "utf8")).get("files"),
          ).toEqual(files);
          expect(await readMergeRequestFile(path)).toEqual(file);
        },
      ),
      { numRuns: 40 },
    );
  });

  it("merge-request-size-limit#AC-2 property: for any file list and limit a condensed body comes with every change once in diff order and the file returns it", async () => {
    const segment = fc.constantFrom(
      "src",
      "docs",
      "memory-bank",
      "bolts",
      "intents",
      "alpha-1a2b3c4d",
      "other-5e6f7a8b",
      "core",
      "a.ts",
      "b.md",
      "\u{1d538}.md",
    );
    const change = fc.record({
      kind: fc.constantFrom("A", "M", "D", "T", "U", "X") as fc.Arbitrary<
        Change["kind"]
      >,
      path: fc
        .array(segment, { minLength: 1, maxLength: 5 })
        .map((parts) => parts.join("/")),
    });
    const minimum = fullBody([]).length + 256;
    await assertProperty(
      fc.asyncProperty(
        fc.array(change, { maxLength: 200 }),
        fc.nat({ max: 3000 }),
        async (changes, extra) => {
          const limit = minimum + extra;
          const full = fullBody(changes);
          const composed = compose(changes, {
            bodyMaxLength: limit,
            moduleFilesThreshold: 10,
          });
          expect(composed.condensed).toBe(full.length > limit);
          if (!composed.condensed) {
            expect(composed.files).toBeUndefined();
            expect(composed.body).toBe(full);
            return;
          }
          expect(composed.files).toEqual(filesOf(changes));
          const dir = makeTempDir("aidlc-mr-");
          const path = join(dir, "merge-request.md");
          await writeMergeRequestFile(path, {
            source: "feature/demo",
            target: "dev",
            title: composed.title,
            body: composed.body,
            files: composed.files ?? [],
          });
          const read = await readMergeRequestFile(path);
          expect(read.files).toEqual(filesOf(changes));
          expect(read.body).toBe(composed.body);
        },
      ),
      { numRuns: 40 },
    );
  });
});
