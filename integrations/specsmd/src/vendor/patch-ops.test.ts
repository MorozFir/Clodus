import { existsSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { UsageError } from "../shared/errors.js";
import { cleanupTempDirs } from "../shared/test-helpers.js";
import { materialize } from "./materialize.js";
import { dropPatch, listPatches, recordPatch } from "./patch-ops.js";
import { parsePatch } from "./patch.js";
import {
  ALL_PATCHES,
  createWorkspace,
  sha,
  snapshot,
  type Workspace,
} from "./test-helpers.js";
import { verify } from "./verify.js";

afterEach(cleanupTempDirs);

const INTRO = ".specsmd/aidlc/skills/intro.md";
const OUTRO = ".specsmd/aidlc/skills/outro.md";
const ROLE = ".claude/agents/specsmd-alpha-role.md";
const always = (): boolean => true;
const check = (ws: Workspace) =>
  verify({ root: ws.root, resolveDependency: always });

function editIntro(ws: Workspace): string {
  const edited = ws
    .read(INTRO)
    .replace(
      "Step 12: do the documented thing number 12.",
      "Step 12: changed by hand.",
    );
  ws.write(INTRO, edited);
  return edited;
}

describe("patch record: existing patch", () => {
  it("replaces the patch file, updates the manifest hashes and verify exits 0", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    const edited = editIntro(ws);
    expect((await check(ws)).exit).toBe(4);
    const report = await recordPatch({
      root: ws.root,
      id: "symbolic-ids",
      files: [INTRO],
      summary: "New summary",
      rationale: "New rationale",
    });
    expect(report.changed).toBe(true);
    expect(report.created).toBe(false);
    expect(report.targets).toEqual([".specsmd/aidlc/memory-bank.yaml", INTRO]);
    const entry = (await listPatches(ws.root))[0];
    expect(entry).toMatchObject({
      id: "symbolic-ids",
      summary: "New summary",
      rationale: "New rationale",
    });
    expect(entry?.result_sha256[INTRO]).toBe(sha(edited));
    expect(entry?.base_sha256[INTRO]).toBe(
      sha(ws.pristine["skills/intro.md"] ?? ""),
    );
    expect(ws.read("third_party/specsmd/patches/symbolic-ids.patch")).toContain(
      "+Step 12: changed by hand.",
    );
    expect((await check(ws)).exit).toBe(0);
  });

  it("keeps header comments of the manifest", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    editIntro(ws);
    await recordPatch({ root: ws.root, id: "symbolic-ids", files: [INTRO] });
    expect(ws.read("third_party/specsmd/UPSTREAM.yaml")).toContain(
      "# RU: Манифест фикстуры.",
    );
  });

  it("keeps files of the patch that are not named in --files", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    editIntro(ws);
    const before = parsePatch(
      ws.read("third_party/specsmd/patches/symbolic-ids.patch"),
    ).find((file) => file.path === ".specsmd/aidlc/memory-bank.yaml");
    await recordPatch({ root: ws.root, id: "symbolic-ids", files: [INTRO] });
    const after = parsePatch(
      ws.read("third_party/specsmd/patches/symbolic-ids.patch"),
    ).find((file) => file.path === ".specsmd/aidlc/memory-bank.yaml");
    expect(after).toEqual(before);
  });

  it("uses the targets of the patch when --files is omitted", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    editIntro(ws);
    const report = await recordPatch({ root: ws.root, id: "symbolic-ids" });
    expect(report.changed).toBe(true);
    expect((await check(ws)).exit).toBe(0);
  });

  it("refuses to record into an earlier patch when a later patch touches the file (exit 2)", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    ws.write(ROLE, `${ws.read(ROLE)}extra\n`);
    const attempt = recordPatch({
      root: ws.root,
      id: "stale-paths",
      files: [ROLE],
    });
    await expect(attempt).rejects.toThrow(UsageError);
    await expect(attempt).rejects.toThrow(
      /last patch touching.*agent-frontmatter/,
    );
    await recordPatch({
      root: ws.root,
      id: "agent-frontmatter",
      files: [ROLE],
    });
    expect((await check(ws)).exit).toBe(0);
  });

  it("removes a file from the patch when the work file equals the state before the patch", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    ws.write(
      ".specsmd/aidlc/memory-bank.yaml",
      ws.pristine["memory-bank.yaml"] ?? "",
    );
    const report = await recordPatch({
      root: ws.root,
      id: "symbolic-ids",
      files: [".specsmd/aidlc/memory-bank.yaml"],
    });
    expect(report.removed_targets).toEqual([".specsmd/aidlc/memory-bank.yaml"]);
    expect(report.targets).toEqual([INTRO]);
    expect((await check(ws)).exit).toBe(0);
  });

  it("refuses to empty a patch and points to patch drop (exit 2)", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    ws.write(INTRO, ws.pristine["skills/intro.md"] ?? "");
    ws.write(
      ".specsmd/aidlc/memory-bank.yaml",
      ws.pristine["memory-bank.yaml"] ?? "",
    );
    const attempt = recordPatch({
      root: ws.root,
      id: "symbolic-ids",
      files: [INTRO, ".specsmd/aidlc/memory-bank.yaml"],
    });
    await expect(attempt).rejects.toThrow(UsageError);
    await expect(attempt).rejects.toThrow(/patch drop/);
  });

  it("is a no-op with a message when there is no difference", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    const before = snapshot(ws.root);
    const report = await recordPatch({
      root: ws.root,
      id: "symbolic-ids",
      files: [INTRO],
    });
    expect(report.changed).toBe(false);
    expect(report.message).toMatch(/no difference/i);
    expect(snapshot(ws.root)).toEqual(before);
  });
});

describe("patch record: new patch", () => {
  it("creates the patch at the end of the order with normalized paths and no index lines", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    ws.write(
      OUTRO,
      ws.read(OUTRO).replace("Close the loop.", "Close the loop now."),
    );
    const report = await recordPatch({
      root: ws.root,
      id: "outro-wording",
      files: [OUTRO],
      summary: "Wording",
      rationale: "Clarity",
    });
    expect(report.created).toBe(true);
    const list = await listPatches(ws.root);
    expect(list.map((entry) => `${String(entry.order)}:${entry.id}`)).toEqual([
      "1:symbolic-ids",
      "2:stale-paths",
      "3:agent-frontmatter",
      "4:outro-wording",
    ]);
    const text = ws.read("third_party/specsmd/patches/outro-wording.patch");
    expect(
      text.startsWith(
        `diff --git a/${OUTRO} b/${OUTRO}\n--- a/${OUTRO}\n+++ b/${OUTRO}\n@@ `,
      ),
    ).toBe(true);
    expect(text).not.toMatch(/^index /m);
    expect(text).not.toContain("\r");
    expect((await check(ws)).exit).toBe(0);
  });

  it("without --files records every modified target", async () => {
    const ws = createWorkspace();
    ws.write(OUTRO, "# Outro\nchanged\n");
    ws.write(INTRO, `${ws.read(INTRO)}tail\n`);
    const report = await recordPatch({ root: ws.root, id: "local" });
    expect(report.targets).toEqual([INTRO, OUTRO]);
    expect((await check(ws)).exit).toBe(0);
  });

  it("is a no-op when nothing differs", async () => {
    const ws = createWorkspace();
    const before = snapshot(ws.root);
    const report = await recordPatch({ root: ws.root, id: "local" });
    expect(report.changed).toBe(false);
    expect(snapshot(ws.root)).toEqual(before);
  });

  it("encodes a file without a trailing newline and applies it exactly", async () => {
    const ws = createWorkspace();
    ws.write(
      OUTRO,
      "# Outro\n\nSummarize the work.\nHand over the result.\nClose the loop.",
    );
    await recordPatch({ root: ws.root, id: "no-eol", files: [OUTRO] });
    expect(ws.read("third_party/specsmd/patches/no-eol.patch")).toContain(
      "\\ No newline at end of file",
    );
    unlinkSync(join(ws.root, OUTRO));
    await materialize({ root: ws.root });
    expect(ws.read(OUTRO)).toBe(
      "# Outro\n\nSummarize the work.\nHand over the result.\nClose the loop.",
    );
    expect((await check(ws)).exit).toBe(0);
  });

  it("rejects an invalid id, an unmapped file and a binary file with a usage error", async () => {
    const ws = createWorkspace();
    ws.write(OUTRO, "changed\n");
    await expect(
      recordPatch({ root: ws.root, id: "Bad_Id", files: [OUTRO] }),
    ).rejects.toThrow(UsageError);
    ws.write("docs/note.md", "x\n");
    await expect(
      recordPatch({ root: ws.root, id: "ok-id", files: ["docs/note.md"] }),
    ).rejects.toThrow(/not a mapped target/);
    writeFileSync(join(ws.root, OUTRO), Buffer.from([0x61, 0x00, 0x62]));
    await expect(
      recordPatch({ root: ws.root, id: "ok-id", files: [OUTRO] }),
    ).rejects.toThrow(/binary/);
  });

  it("rejects a missing file", async () => {
    const ws = createWorkspace();
    unlinkSync(join(ws.root, OUTRO));
    await expect(
      recordPatch({ root: ws.root, id: "ok-id", files: [OUTRO] }),
    ).rejects.toThrow(UsageError);
  });
});

describe("patch list", () => {
  it("returns id, order, targets and hashes", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    const list = await listPatches(ws.root);
    expect(list).toHaveLength(3);
    expect(list[0]).toEqual({
      id: "symbolic-ids",
      order: 1,
      file: "third_party/specsmd/patches/symbolic-ids.patch",
      summary: "Replace ordinal ids with symbolic slugs",
      rationale: "Project rule on identifiers",
      targets: Object.keys(ws.patches[0]?.base ?? {}).sort(),
      base_sha256: ws.patches[0]?.base,
      result_sha256: ws.patches[0]?.result,
    });
  });

  it("is empty without patches", async () => {
    const ws = createWorkspace();
    expect(await listPatches(ws.root)).toEqual([]);
  });
});

describe("patch drop", () => {
  it("removes an independent patch and requires materialize afterwards", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    const report = await dropPatch({ root: ws.root, id: "symbolic-ids" });
    expect(report.materialize_required).toBe(true);
    expect(
      existsSync(
        join(ws.root, "third_party/specsmd/patches/symbolic-ids.patch"),
      ),
    ).toBe(false);
    expect((await listPatches(ws.root)).map((entry) => entry.id)).toEqual([
      "stale-paths",
      "agent-frontmatter",
    ]);
    expect((await check(ws)).exit).toBe(4);
    await materialize({ root: ws.root, force: true });
    expect(ws.read(INTRO)).toBe(ws.pristine["skills/intro.md"]);
    expect((await check(ws)).exit).toBe(0);
  });

  it("refuses a patch that later patches depend on (exit 2)", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    const attempt = dropPatch({ root: ws.root, id: "stale-paths" });
    await expect(attempt).rejects.toThrow(UsageError);
    await expect(attempt).rejects.toThrow(/agent-frontmatter/);
    expect(
      existsSync(
        join(ws.root, "third_party/specsmd/patches/stale-paths.patch"),
      ),
    ).toBe(true);
  });

  it("rejects an unknown id", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    await expect(dropPatch({ root: ws.root, id: "nope" })).rejects.toThrow(
      UsageError,
    );
  });
});
