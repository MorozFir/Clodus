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
