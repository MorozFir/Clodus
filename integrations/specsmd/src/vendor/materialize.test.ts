import {
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  unlinkSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { LockTimeoutError } from "../shared/errors.js";
import { withLock } from "../shared/fs-atomic.js";
import {
  cleanupTempDirs,
  gitSync,
  makeTempDir,
} from "../shared/test-helpers.js";
import { materialize } from "./materialize.js";
import {
  CollisionError,
  PatchApplyError,
  ProvenanceError,
} from "./sync-errors.js";
import {
  ALL_PATCHES,
  createWorkspace,
  readTree,
  snapshot,
} from "./test-helpers.js";
import { verify } from "./verify.js";

afterEach(cleanupTempDirs);

const FIXED = new Date("2026-10-06T08:09:10.123Z");
const base = (root: string) => ({ root, now: () => FIXED });
const always = (): boolean => true;

describe("materialize: fresh workspace", () => {
  it("writes every mapped target and the installed manifest; verify then exits 0", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES, materialized: false });
    expect(existsSync(join(ws.root, ".specsmd"))).toBe(false);
    const report = await materialize(base(ws.root));
    expect(report.exit).toBe(0);
    for (const [path, content] of Object.entries(ws.targets)) {
      expect(ws.read(path)).toBe(content);
    }
    expect(report.written).toEqual(
      expect.arrayContaining(Object.keys(ws.targets)),
    );
    expect(parse(ws.read(".specsmd/manifest.yaml"))).toEqual({
      flow: "aidlc",
      version: "1",
      installed_at: "2026-10-06T08:09:10.123Z",
      tools: ["claude"],
    });
    expect(report.installed_manifest).toBe("created");
    expect(
      (await verify({ root: ws.root, resolveDependency: always })).exit,
    ).toBe(0);
    expect(existsSync(join(ws.root, ".aidlc-sync"))).toBe(false);
  });

  it("writes the installed manifest in the upstream format (quoted timestamp)", async () => {
    const ws = createWorkspace({
      patches: ALL_PATCHES,
      materialized: false,
      version: "0.1.74",
    });
    await materialize(base(ws.root));
    expect(ws.read(".specsmd/manifest.yaml")).toBe(
      "flow: aidlc\nversion: 0.1.74\ninstalled_at: '2026-10-06T08:09:10.123Z'\ntools:\n  - claude\n",
    );
  });

  it("recreates missing directories (after an uninstall)", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    rmSync(join(ws.root, ".specsmd"), { recursive: true });
    rmSync(join(ws.root, ".claude"), { recursive: true });
    const report = await materialize(base(ws.root));
    expect(report.exit).toBe(0);
    expect(ws.read(".specsmd/aidlc/skills/intro.md")).toBe(
      ws.targets[".specsmd/aidlc/skills/intro.md"],
    );
    expect(
      (await verify({ root: ws.root, resolveDependency: always })).exit,
    ).toBe(0);
  });

  it("is idempotent: a second run changes nothing, not even installed_at", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES, materialized: false });
    await materialize(base(ws.root));
    const before = snapshot(ws.root);
    const report = await materialize({
      root: ws.root,
      now: () => new Date("2030-01-01T00:00:00Z"),
    });
    expect(report.exit).toBe(0);
    expect(report.written).toEqual([]);
    expect(report.installed_manifest).toBe("unchanged");
    expect(report.planned.every((item) => item.action === "unchanged")).toBe(
      true,
    );
    expect(snapshot(ws.root)).toEqual(before);
  });

  it("rewrites the installed manifest when the version differs", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    ws.write(
      ".specsmd/manifest.yaml",
      "flow: aidlc\nversion: 0.0.1\ninstalled_at: '2020-01-01T00:00:00.000Z'\ntools:\n  - claude\n",
    );
    const report = await materialize(base(ws.root));
    expect(report.installed_manifest).toBe("updated");
    expect(parse(ws.read(".specsmd/manifest.yaml"))).toMatchObject({
      version: "1",
      installed_at: "2026-10-06T08:09:10.123Z",
    });
  });
});

describe("materialize: drift", () => {
  it("without --force exits 4, lists the drifted paths and writes nothing", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    ws.write(".specsmd/aidlc/skills/intro.md", "hand edit\n");
    unlinkSync(join(ws.root, ".specsmd/aidlc/README.md"));
    const before = snapshot(ws.root);
    const report = await materialize(base(ws.root));
    expect(report.exit).toBe(4);
    expect(report.drift.map((item) => item.path)).toEqual([
      ".specsmd/aidlc/skills/intro.md",
    ]);
    expect(report.written).toEqual([]);
    expect(snapshot(ws.root)).toEqual(before);
  });

  it("with --force overwrites and saves the previous content under .aidlc-sync/backup", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    ws.write(".specsmd/aidlc/skills/intro.md", "hand edit\n");
    const report = await materialize({ ...base(ws.root), force: true });
    expect(report.exit).toBe(0);
    expect(ws.read(".specsmd/aidlc/skills/intro.md")).toBe(
      ws.targets[".specsmd/aidlc/skills/intro.md"],
    );
    expect(
      readFileSync(
        join(ws.root, ".aidlc-sync/backup/.specsmd/aidlc/skills/intro.md"),
        "utf8",
      ),
    ).toBe("hand edit\n");
    expect(report.backed_up).toEqual([".specsmd/aidlc/skills/intro.md"]);
    expect(
      (await verify({ root: ws.root, resolveDependency: always })).exit,
    ).toBe(0);
    expect(existsSync(join(ws.root, ".aidlc-sync/stage"))).toBe(false);
  });
});

describe("materialize: overlay and unmapped files", () => {
  it("never writes or deletes overlay, unmapped or orphan files", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    ws.write(".specsmd/aidlc/templates/own/extra.md", "overlay\n");
    ws.write(".specsmd/aidlc/templates/own.md", "overlay file\n");
    ws.write(".specsmd/aidlc/skills/stray.md", "orphan\n");
    ws.write("docs/note.md", "unmapped\n");
    unlinkSync(join(ws.root, ".specsmd/aidlc/README.md"));
    const report = await materialize(base(ws.root));
    expect(report.exit).toBe(0);
    expect(ws.read(".specsmd/aidlc/templates/own/extra.md")).toBe("overlay\n");
    expect(ws.read(".specsmd/aidlc/templates/own.md")).toBe("overlay file\n");
    expect(ws.read(".specsmd/aidlc/skills/stray.md")).toBe("orphan\n");
    expect(ws.read("docs/note.md")).toBe("unmapped\n");
    expect(report.orphans).toEqual([".specsmd/aidlc/skills/stray.md"]);
    expect(report.written).toEqual([".specsmd/aidlc/README.md"]);
  });
});

describe("materialize: --dry-run", () => {
  it("prints the planned writes and changes no file", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    unlinkSync(join(ws.root, ".specsmd/aidlc/README.md"));
    rmSync(join(ws.root, ".claude"), { recursive: true });
    const before = snapshot(ws.root);
    const report = await materialize({ ...base(ws.root), dryRun: true });
    expect(report.dry_run).toBe(true);
    expect(report.exit).toBe(0);
    expect(report.written).toEqual([]);
    expect(
      report.planned
        .filter((item) => item.action === "create")
        .map((item) => item.path),
    ).toEqual([
      ".claude/agents/specsmd-alpha-role.md",
      ".claude/commands/specsmd-alpha-role.md",
      ".specsmd/aidlc/README.md",
    ]);
    expect(snapshot(ws.root)).toEqual(before);
    expect(existsSync(join(ws.root, ".aidlc-sync"))).toBe(false);
  });

  it("reports drift in a dry run without --force", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    ws.write(".specsmd/aidlc/skills/outro.md", "edit\n");
    const report = await materialize({ ...base(ws.root), dryRun: true });
    expect(report.exit).toBe(4);
    expect(
      report.planned.find(
        (item) => item.path === ".specsmd/aidlc/skills/outro.md",
      )?.action,
    ).toBe("update");
  });
});

describe("materialize: failures", () => {
  it("blocks a concurrent run through the lock", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES, materialized: false });
    await withLock(join(ws.root, "third_party/specsmd"), async () => {
      await expect(
        materialize({ ...base(ws.root), lockTimeoutMs: 100 }),
      ).rejects.toThrow(LockTimeoutError);
    });
    expect(existsSync(join(ws.root, ".specsmd"))).toBe(false);
  });

  it("leaves the work tree untouched, removes staging and fails when the disk errors during staging", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES, materialized: false });
    const before = snapshot(ws.root);
    let staged = 0;
    await expect(
      materialize({
        ...base(ws.root),
        onStaged: () => {
          staged += 1;
          if (staged === 3) {
            throw new Error("no space left on device");
          }
        },
      }),
    ).rejects.toThrow("no space left on device");
    expect(snapshot(ws.root)).toEqual(before);
    expect(existsSync(join(ws.root, ".aidlc-sync"))).toBe(false);
  });

  it("refuses to write from a broken pristine copy (exit 5)", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES, materialized: false });
    ws.write("third_party/specsmd/aidlc/skills/outro.md", "changed\n");
    await expect(materialize(base(ws.root))).rejects.toThrow(ProvenanceError);
    expect(existsSync(join(ws.root, ".specsmd"))).toBe(false);
  });

  it("refuses an overlay that collides with a mapped path (exit 6)", async () => {
    const ws = createWorkspace({
      patches: ALL_PATCHES,
      materialized: false,
      overlay: [".specsmd/aidlc/skills/**"],
    });
    await expect(materialize(base(ws.root))).rejects.toThrow(CollisionError);
    expect(existsSync(join(ws.root, ".specsmd"))).toBe(false);
  });

  it("fails with the patch id when a patch no longer applies (exit 4)", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES, materialized: false });
    const path = "third_party/specsmd/patches/symbolic-ids.patch";
    ws.write(
      path,
      ws
        .read(path)
        .replace(
          " Step 1: do the documented thing number 1.",
          " Step 1: other.",
        ),
    );
    await expect(materialize(base(ws.root))).rejects.toThrow(PatchApplyError);
    await expect(materialize(base(ws.root))).rejects.toThrow(/symbolic-ids/);
    expect(existsSync(join(ws.root, ".specsmd"))).toBe(false);
  });

  it("leaves a clean git status apart from the written files", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    await materialize(base(ws.root));
    expect(gitSync(ws.root, "status", "--porcelain")).toBe("");
    expect(readTree(ws.root, [".git"])[".specsmd/aidlc/README.md"]).toBe(
      ws.pristine["README.md"],
    );
  });
});

describe("materialize: symbolic links (sync-symlink-refusal)", () => {
  it("fails with --force and writes nothing outside when a mapped directory is a symlink", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES, materialized: false });
    const outside = makeTempDir();
    symlinkSync(outside, join(ws.root, ".specsmd"));
    await expect(
      materialize({ ...base(ws.root), force: true }),
    ).rejects.toThrow(/symbolic link/);
    expect(readdirSync(outside)).toEqual([]);
    expect(existsSync(join(ws.root, ".claude"))).toBe(false);
  });

  it("does not copy a backup through a symlinked working directory", async () => {
    const ws = createWorkspace({ patches: ALL_PATCHES });
    ws.write(".specsmd/aidlc/skills/intro.md", "locally edited\n");
    const outside = makeTempDir();
    symlinkSync(outside, join(ws.root, ".aidlc-sync"));
    await expect(
      materialize({ ...base(ws.root), force: true }),
    ).rejects.toThrow(/symbolic link/);
    expect(readdirSync(outside)).toEqual([]);
  });
});
