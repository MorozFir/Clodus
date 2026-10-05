import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../shared/test-helpers.js";
import { status } from "./status.js";
import {
  ALL_PATCHES,
  createUpstream,
  createNpmStub,
  createWorkspace,
  fixtureTree,
} from "./test-helpers.js";
import { upgrade } from "./upgrade.js";

afterEach(cleanupTempDirs);
const always = (): boolean => true;

describe("status", () => {
  it("reports version, commit, tree, patches with target counts, zero drift, overlay count and no pending upgrade", async () => {
    const ws = createWorkspace({
      patches: ALL_PATCHES,
      version: "0.1.74",
      commit: "a".repeat(40),
    });
    ws.write(".specsmd/aidlc/templates/own/x.md", "overlay\n");
    const report = await status({ root: ws.root, resolveDependency: always });
    expect(report.exit).toBe(0);
    expect(report.upstream).toMatchObject({
      version: "0.1.74",
      ref: "v1",
      commit: "a".repeat(40),
    });
    expect(report.upstream.tree).toMatch(/^[0-9a-f]{40}$/);
    expect(report.patches).toEqual([
      { id: "symbolic-ids", order: 1, targets: 2 },
      { id: "stale-paths", order: 2, targets: 2 },
      { id: "agent-frontmatter", order: 3, targets: 1 },
    ]);
    expect(report.drift).toBe(0);
    expect(report.verify_exit).toBe(0);
    expect(report.overlay).toEqual({ globs: 2, files: 1 });
    expect(report.pending_upgrade).toBeNull();
  });

  it("counts drifted files without failing", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    ws.write(".specsmd/aidlc/skills/outro.md", "edit\n");
    const report = await status({ root: ws.root, resolveDependency: always });
    expect(report.exit).toBe(0);
    expect(report.drift).toBe(1);
    expect(report.verify_exit).toBe(4);
  });

  it("reports the pending patch and the conflicted files of an interrupted upgrade", async () => {
    const v2 = {
      ...fixtureTree(),
      "skills/intro.md": (fixtureTree()["skills/intro.md"] ?? "").replace(
        "Create intents under {NNN}-{intent-name} and keep names stable.",
        "Create every intent below the {NNN}-{intent-name} folder.",
      ),
    };
    const upstream = createUpstream({ v1: fixtureTree(), v2 });
    const ws = createWorkspace({
      patches: ALL_PATCHES,
      repository: upstream.url,
    });
    const stub = createNpmStub({});
    await upgrade({
      root: ws.root,
      ref: "v2",
      env: { PATH: `${stub}:${process.env["PATH"] ?? ""}` },
    });
    const report = await status({ root: ws.root, resolveDependency: always });
    expect(report.pending_upgrade).toEqual({
      ref: "v2",
      version: "2",
      pending_patch: "symbolic-ids",
      completed: [],
      conflicted: [{ path: ".specsmd/aidlc/skills/intro.md", kind: "content" }],
    });
  });
});
