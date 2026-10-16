import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../shared/test-helpers.js";
import { doctor, type DoctorProbe } from "./doctor.js";
import { ALL_PATCHES, createWorkspace } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const healthy: DoctorProbe = {
  nodeVersion: "22.1.0",
  gitVersion: () => Promise.resolve("2.47.3"),
  resolveDependency: () => true,
};

describe("doctor", () => {
  it("exits 0 for a healthy repository", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    const report = await doctor({ root: ws.root, probe: healthy });
    expect(report.exit).toBe(0);
    expect(report.problems).toEqual([]);
    expect(report.node).toEqual({
      detected: "22.1.0",
      required: "20.19",
      ok: true,
    });
    expect(report.git).toEqual({
      detected: "2.47.3",
      required: "2.40",
      ok: true,
    });
    expect(report.dependencies).toEqual([
      { name: "fs-extra", resolvable: true },
      { name: "js-yaml", resolvable: true },
    ]);
  });

  it("exits 5 naming fs-extra and js-yaml when they are not resolvable from the scripts directory", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    const report = await doctor({
      root: ws.root,
      probe: { ...healthy, resolveDependency: () => false },
    });
    expect(report.exit).toBe(5);
    const messages = report.problems
      .map((problem) => problem.message)
      .join("\n");
    expect(messages).toContain("fs-extra");
    expect(messages).toContain("js-yaml");
    expect(messages).toContain(".specsmd/aidlc/scripts/");
  });

  it("reports a role definition file without a name and exits 4", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    ws.write(
      ".claude/agents/aidlc-extra.md",
      "---\ndescription: Extra\n---\nBody\n",
    );
    const report = await doctor({ root: ws.root, probe: healthy });
    expect(report.exit).toBe(4);
    expect(report.problems).toEqual([
      expect.objectContaining({
        kind: "frontmatter",
        path: ".claude/agents/aidlc-extra.md",
        exit: 4,
      }),
    ]);
    expect(report.problems[0]?.message).toContain("name");
  });

  it("reports a missing description and a file without frontmatter", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    ws.write(".claude/agents/aidlc-a.md", "---\nname: aidlc-a\n---\nBody\n");
    ws.write(".claude/agents/aidlc-b.md", "No frontmatter\n");
    const report = await doctor({ root: ws.root, probe: healthy });
    expect(report.problems.map((problem) => problem.path)).toEqual([
      ".claude/agents/aidlc-a.md",
      ".claude/agents/aidlc-b.md",
    ]);
  });

  it("exits 5 with detected and required versions when Node is too old", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    const report = await doctor({
      root: ws.root,
      probe: { ...healthy, nodeVersion: "18.19.0" },
    });
    expect(report.exit).toBe(5);
    expect(report.node.ok).toBe(false);
    expect(report.problems[0]?.message).toMatch(/18\.19\.0.*20\.19/);
  });

  it("exits 5 with detected and required versions when git is too old or missing", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    const old = await doctor({
      root: ws.root,
      probe: { ...healthy, gitVersion: () => Promise.resolve("2.39.2") },
    });
    expect(old.exit).toBe(5);
    expect(old.problems[0]?.message).toMatch(/2\.39\.2.*2\.40/);
    const missing = await doctor({
      root: ws.root,
      probe: { ...healthy, gitVersion: () => Promise.resolve(undefined) },
    });
    expect(missing.exit).toBe(5);
    expect(missing.git.detected).toBeNull();
  });

  it("reports an overlay file named like an installer-owned file", async () => {
    const ws = createWorkspace({
      patches: ALL_PATCHES,
      overlay: [
        ".claude/agents/specsmd-*.md",
        ".specsmd/aidlc/templates/own/**",
      ],
    });
    mkdirSync(join(ws.root, ".claude/agents"), { recursive: true });
    writeFileSync(
      join(ws.root, ".claude/agents/specsmd-custom.md"),
      "---\nname: specsmd-custom\ndescription: x\n---\n",
    );
    const report = await doctor({ root: ws.root, probe: healthy });
    expect(
      report.problems.some(
        (p) =>
          p.kind === "overlay-name" &&
          p.path === ".claude/agents/specsmd-custom.md",
      ),
    ).toBe(true);
  });

  it("includes the verify result and keeps checking the environment when verify fails", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    ws.write(".specsmd/aidlc/skills/outro.md", "edit\n");
    const drifted = await doctor({ root: ws.root, probe: healthy });
    expect(drifted.exit).toBe(4);
    expect(drifted.verify?.drift).toHaveLength(1);
    ws.write("third_party/specsmd/UPSTREAM.yaml", "schema: nope\n");
    const broken = await doctor({
      root: ws.root,
      probe: { ...healthy, nodeVersion: "18.0.0" },
    });
    expect(broken.exit).toBe(5);
    expect(broken.verify).toBeNull();
    expect(broken.problems.map((p) => p.kind)).toEqual(
      expect.arrayContaining(["verify", "node"]),
    );
  });
});
