import { chmodSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { gitSync, cleanupTempDirs } from "../shared/test-helpers.js";
import { withLock } from "../shared/fs-atomic.js";
import { LockTimeoutError } from "../shared/errors.js";
import { SYNC_EXIT } from "../shared/exit-codes.js";
import { ProvenanceError } from "./sync-errors.js";
import { ALL_PATCHES, createWorkspace, snapshot } from "./test-helpers.js";
import { verify } from "./verify.js";

afterEach(cleanupTempDirs);

const always = (): boolean => true;

// EN: Replaces the first occurrence of `from` after the entry of the given patch id.
// RU: Заменяет первое вхождение `from` после записи патча с заданным идентификатором.
function replaceInPatchEntry(
  manifest: string,
  id: string,
  from: string,
  to: string,
): string {
  const start = manifest.indexOf(`- id: ${id}`);
  const at = manifest.indexOf(from, start);
  return `${manifest.slice(0, at)}${to}${manifest.slice(at + from.length)}`;
}
const opts = (root: string) => ({ root, resolveDependency: always });

describe("verify: healthy repository", () => {
  it("exits 0 with zero drift when files equal pristine + mapping + patches", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    const report = await verify(opts(ws.root));
    expect(report.exit).toBe(SYNC_EXIT.OK);
    expect(report.drift).toEqual([]);
    expect(report.collisions).toEqual([]);
    expect(report.pristine.mismatches).toEqual([]);
    expect(report.pristine.tree.ok).toBe(true);
    expect(report.pristine.files).toBe(Object.keys(ws.pristine).length);
    expect(report.patches.map((p) => `${p.id}:${p.status}`)).toEqual([
      "symbolic-ids:ok",
      "stale-paths:ok",
      "agent-frontmatter:ok",
    ]);
  });

  it("is read-only: the work tree is unchanged afterwards", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    const before = snapshot(ws.root);
    await verify(opts(ws.root));
    expect(snapshot(ws.root)).toEqual(before);
    expect(gitSync(ws.root, "status", "--porcelain")).toBe("");
  });

  it("completes well under five seconds", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    const started = Date.now();
    await verify(opts(ws.root));
    expect(Date.now() - started).toBeLessThan(5000);
  });

  it("works without patches", async () => {
    const ws = createWorkspace();
    expect((await verify(opts(ws.root))).exit).toBe(0);
  });
});

describe("verify: pristine integrity (exit 5)", () => {
  it("names a pristine file with one changed byte (sha256 and tree id mismatch)", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    ws.write(
      "third_party/specsmd/aidlc/skills/outro.md",
      ws
        .read("third_party/specsmd/aidlc/skills/outro.md")
        .replace("Summarize", "Summarise"),
    );
    const report = await verify(opts(ws.root));
    expect(report.exit).toBe(SYNC_EXIT.PROVENANCE);
    expect(report.pristine.mismatches).toEqual([
      expect.objectContaining({ path: "skills/outro.md", kind: "sha256" }),
    ]);
    expect(report.pristine.tree.ok).toBe(false);
    expect(report.pristine.tree.actual).not.toBe(report.pristine.tree.expected);
  });

  it("reports a missing and an extra pristine file", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    unlinkSync(join(ws.root, "third_party/specsmd/aidlc/README.md"));
    writeFileSync(join(ws.root, "third_party/specsmd/aidlc/extra.md"), "x\n");
    const report = await verify(opts(ws.root));
    expect(report.exit).toBe(5);
    expect(report.pristine.mismatches).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: "README.md", kind: "missing" }),
        expect.objectContaining({ path: "extra.md", kind: "extra" }),
      ]),
    );
  });

  it("reports a mode change", async () => {
    const ws = createWorkspace();
    chmodSync(
      join(ws.root, "third_party/specsmd/aidlc/scripts/run.cjs"),
      0o755,
    );
    const report = await verify(opts(ws.root));
    expect(report.exit).toBe(5);
    expect(report.pristine.mismatches).toEqual([
      expect.objectContaining({
        path: "scripts/run.cjs",
        kind: "mode",
        expected: "100644",
        actual: "100755",
      }),
    ]);
  });

  it("checks the work tree content, not HEAD", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    const path = "third_party/specsmd/aidlc/skills/outro.md";
    const original = ws.read(path);
    ws.write(path, `${original}tampered\n`);
    gitSync(ws.root, "commit", "-q", "-am", "tamper");
    expect((await verify(opts(ws.root))).exit).toBe(5);
    ws.write(path, original);
    expect((await verify(opts(ws.root))).exit).toBe(0);
  });

  it("does not look at targets when the pristine copy is broken", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    ws.write("third_party/specsmd/aidlc/README.md", "changed\n");
    ws.write(".specsmd/aidlc/skills/outro.md", "drifted\n");
    const report = await verify(opts(ws.root));
    expect(report.exit).toBe(5);
    expect(report.drift).toEqual([]);
  });

  it("throws a provenance error naming the path when the manifest is missing", async () => {
    const ws = createWorkspace();
    rmSync(join(ws.root, "third_party/specsmd/UPSTREAM.yaml"));
    await expect(verify(opts(ws.root))).rejects.toThrow(ProvenanceError);
    await expect(verify(opts(ws.root))).rejects.toThrow(
      /third_party\/specsmd\/UPSTREAM\.yaml/,
    );
  });

  it("throws for a manifest that violates the validation rules", async () => {
    const ws = createWorkspace();
    const manifest = ws
      .read("third_party/specsmd/UPSTREAM.yaml")
      .replace(
        /mapping:[\s\S]*?\npatches:/,
        `mapping:\n  - from: "commands/{name}.md"\n    to: [".c/{name}.md"]\npatches:`,
      );
    ws.write("third_party/specsmd/UPSTREAM.yaml", manifest);
    await expect(verify(opts(ws.root))).rejects.toThrow(
      /not covered by the mapping/,
    );
  });
});

describe("verify: drift (exit 4)", () => {
  it("reports a hand-edited target as modified with patch candidates", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    ws.write(
      ".specsmd/aidlc/skills/intro.md",
      `${ws.read(".specsmd/aidlc/skills/intro.md")}manual edit\n`,
    );
    const report = await verify(opts(ws.root));
    expect(report.exit).toBe(SYNC_EXIT.DRIFT);
    expect(report.drift).toEqual([
      {
        path: ".specsmd/aidlc/skills/intro.md",
        kind: "modified",
        patch_candidates: ["symbolic-ids"],
      },
    ]);
  });

  it("lists every patch that touches the file and none for an unpatched file", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    ws.write(".claude/agents/specsmd-alpha-role.md", "changed\n");
    ws.write(".specsmd/aidlc/skills/outro.md", "changed\n");
    const report = await verify(opts(ws.root));
    expect(report.drift).toEqual([
      {
        path: ".claude/agents/specsmd-alpha-role.md",
        kind: "modified",
        patch_candidates: ["stale-paths", "agent-frontmatter"],
      },
      {
        path: ".specsmd/aidlc/skills/outro.md",
        kind: "modified",
        patch_candidates: [],
      },
    ]);
  });

  it("reports a deleted target as missing", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    unlinkSync(join(ws.root, ".specsmd/aidlc/README.md"));
    const report = await verify(opts(ws.root));
    expect(report.exit).toBe(4);
    expect(report.drift).toEqual([
      {
        path: ".specsmd/aidlc/README.md",
        kind: "missing",
        patch_candidates: [],
      },
    ]);
  });

  it("treats a missing .specsmd directory as drift of every target below it", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    rmSync(join(ws.root, ".specsmd"), { recursive: true });
    const report = await verify(opts(ws.root));
    expect(report.exit).toBe(4);
    expect(report.drift.every((entry) => entry.kind === "missing")).toBe(true);
    expect(report.drift.length).toBeGreaterThan(5);
  });

  it("names the patch id when a patch context no longer matches its base", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    const path = "third_party/specsmd/patches/symbolic-ids.patch";
    ws.write(
      path,
      ws
        .read(path)
        .replace(
          " Step 1: do the documented thing number 1.",
          " Step 1: tampered context.",
        ),
    );
    const report = await verify(opts(ws.root));
    expect(report.exit).toBe(4);
    expect(report.patches[0]).toMatchObject({
      id: "symbolic-ids",
      status: "failed",
    });
    expect(report.patches[0]?.error).toContain("context mismatch");
    expect(report.patches.slice(1).map((p) => p.status)).toEqual([
      "skipped",
      "skipped",
    ]);
    expect(report.drift).toEqual([]);
  });

  it("names the patch id when base_sha256 does not match the state it applies to", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    const manifest = ws.read("third_party/specsmd/UPSTREAM.yaml");
    const base =
      ws.patches[1]?.base[".claude/agents/specsmd-alpha-role.md"] ?? "";
    ws.write(
      "third_party/specsmd/UPSTREAM.yaml",
      replaceInPatchEntry(manifest, "stale-paths", base, "f".repeat(64)),
    );
    const report = await verify(opts(ws.root));
    expect(report.exit).toBe(4);
    expect(report.patches.find((p) => p.status === "failed")).toMatchObject({
      id: "stale-paths",
    });
  });

  it("fails a patch whose result_sha256 differs from the applied result", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    const manifest = ws.read("third_party/specsmd/UPSTREAM.yaml");
    const result =
      ws.patches[0]?.result[".specsmd/aidlc/memory-bank.yaml"] ?? "";
    ws.write(
      "third_party/specsmd/UPSTREAM.yaml",
      replaceInPatchEntry(manifest, "symbolic-ids", result, "f".repeat(64)),
    );
    const report = await verify(opts(ws.root));
    expect(report.exit).toBe(4);
    expect(report.patches[0]?.error).toContain("result_sha256");
  });

  it("reports a missing patch file as a manifest problem (exit 5 via throw)", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    unlinkSync(join(ws.root, "third_party/specsmd/patches/stale-paths.patch"));
    await expect(verify(opts(ws.root))).rejects.toThrow(/stale-paths\.patch/);
  });
});

describe("verify: overlay collisions (exit 6)", () => {
  it("names the colliding path", async () => {
    const ws = createWorkspace({
      patches: ALL_PATCHES,
      overlay: [".specsmd/aidlc/skills/**"],
    });
    const report = await verify(opts(ws.root));
    expect(report.exit).toBe(SYNC_EXIT.COLLISION);
    expect(report.collisions.map((c) => c.path)).toEqual([
      ".specsmd/aidlc/skills/intro.md",
      ".specsmd/aidlc/skills/outro.md",
    ]);
  });
});

describe("verify: warnings", () => {
  it("warns about an untracked file inside .specsmd/aidlc without changing the exit code", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    ws.write(".specsmd/aidlc/skills/stray.md", "x\n");
    ws.write(".claude/agents/specsmd-stray.md", "x\n");
    ws.write(".specsmd/aidlc/templates/own/ok.md", "overlay\n");
    const report = await verify(opts(ws.root));
    expect(report.exit).toBe(0);
    expect(report.orphans).toEqual([
      ".claude/agents/specsmd-stray.md",
      ".specsmd/aidlc/skills/stray.md",
    ]);
    expect(
      report.warnings.some((w) =>
        w.startsWith("orphan: .specsmd/aidlc/skills/stray.md"),
      ),
    ).toBe(true);
  });

  it("ignores files outside the mapped prefixes (project files in .claude)", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    ws.write(".claude/agents/aidlc-own.md", "x\n");
    expect((await verify(opts(ws.root))).orphans).toEqual([]);
  });

  it("warns, but does not fail, when script dependencies are unresolvable", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    const report = await verify({
      root: ws.root,
      resolveDependency: () => false,
    });
    expect(report.exit).toBe(0);
    expect(report.warnings.join("\n")).toContain("fs-extra");
    expect(report.warnings.join("\n")).toContain("js-yaml");
  });

  it("warns when the installed manifest is missing", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    unlinkSync(join(ws.root, ".specsmd/manifest.yaml"));
    const report = await verify(opts(ws.root));
    expect(report.exit).toBe(0);
    expect(report.warnings.join("\n")).toContain(".specsmd/manifest.yaml");
  });
});

describe("verify: locking", () => {
  it("waits for the lock and fails with a timeout when it stays taken", async () => {
    const ws = createWorkspace();
    await withLock(join(ws.root, "third_party/specsmd"), async () => {
      await expect(
        verify({
          root: ws.root,
          resolveDependency: always,
          lockTimeoutMs: 150,
        }),
      ).rejects.toThrow(LockTimeoutError);
    });
    expect((await verify(opts(ws.root))).exit).toBe(0);
  });
});
