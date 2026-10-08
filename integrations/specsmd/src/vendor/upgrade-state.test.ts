// EN: Tests of stories upgrade-state-validation and sync-symlink-refusal for the upgrade state.
// RU: Тесты историй upgrade-state-validation и sync-symlink-refusal для состояния обновления.
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, makeTempDir } from "../shared/test-helpers.js";
import { ProvenanceError } from "./sync-errors.js";
import {
  STATE_SCHEMA,
  backupOnce,
  cleanupUpgrade,
  readState,
  restoreBackups,
  statePath,
  writeState,
  type UpgradeState,
} from "./upgrade-state.js";

afterEach(cleanupTempDirs);

const VALID: UpgradeState = {
  schema: STATE_SCHEMA,
  ref: "v0.1.75",
  source: "git",
  version: "0.1.75",
  commit: "a".repeat(40),
  tree: "b".repeat(40),
  npm: { tarball_shasum: "", git_head: "" },
  fetched_at: "2026-10-06T08:09:10Z",
  manifest_sha256: "c".repeat(64),
  allow_drift: false,
  drifted: [".specsmd/aidlc/x.md"],
  pending: "symbolic-ids",
  completed: ["agent-frontmatter"],
  conflicted: [
    { path: ".specsmd/aidlc/skills/intro.md", kind: "content", hunks: 2 },
  ],
  absent: [".specsmd/aidlc/new.md"],
};

function rootWith(state: unknown): string {
  const root = makeTempDir();
  mkdirSync(join(root, ".aidlc-sync"));
  writeFileSync(statePath(root), JSON.stringify(state));
  return root;
}

describe("readState (upgrade-state-validation)", () => {
  it("accepts a state written by writeState and returns it unchanged", async () => {
    const root = makeTempDir();
    await writeState(root, VALID);
    expect(await readState(root)).toEqual(VALID);
  });

  it("returns undefined without a state file", async () => {
    expect(await readState(makeTempDir())).toBeUndefined();
  });

  it("ignores unknown extra fields", async () => {
    const root = rootWith({ ...VALID, extra: { anything: 1 } });
    expect((await readState(root))?.ref).toBe("v0.1.75");
  });

  it("accepts pending null and empty lists", async () => {
    const root = rootWith({
      ...VALID,
      pending: null,
      completed: [],
      conflicted: [],
      absent: [],
      drifted: [],
    });
    expect((await readState(root))?.pending).toBeNull();
  });

  const BAD_PATHS = [
    "../victim.txt",
    "a/../../victim.txt",
    "/etc/passwd",
    "",
    "a/../..",
    "a\0b",
  ];

  it.each(BAD_PATHS)("rejects %j in absent", async (path) => {
    const root = rootWith({ ...VALID, absent: [path] });
    await expect(readState(root)).rejects.toThrow(ProvenanceError);
    await expect(readState(root)).rejects.toThrow(/absent/);
  });

  it.each(BAD_PATHS)("rejects %j in drifted", async (path) => {
    const root = rootWith({ ...VALID, drifted: [path] });
    await expect(readState(root)).rejects.toThrow(/drifted/);
  });

  it.each(BAD_PATHS)("rejects %j in conflicted[].path", async (path) => {
    const root = rootWith({
      ...VALID,
      conflicted: [{ path, kind: "content", hunks: 1 }],
    });
    await expect(readState(root)).rejects.toThrow(/conflicted/);
  });

  it.each([
    ["source outside the known set", { source: "ftp" }, /source/],
    ["allow_drift that is not boolean", { allow_drift: "yes" }, /allow_drift/],
    ["absent that is not an array", { absent: "x" }, /absent/],
    ["absent with a non-string", { absent: [1] }, /absent/],
    ["completed with a non-string", { completed: [1] }, /completed/],
    ["pending of a wrong type", { pending: 5 }, /pending/],
    ["ref of a wrong type", { ref: 5 }, /ref/],
    ["npm that is not an object", { npm: "x" }, /npm/],
    ["npm with a missing field", { npm: { tarball_shasum: "" } }, /npm/],
    [
      "conflict kind outside the known set",
      { conflicted: [{ path: "a", kind: "other", hunks: 1 }] },
      /kind/,
    ],
    [
      "conflict hunks that is negative",
      { conflicted: [{ path: "a", kind: "content", hunks: -1 }] },
      /hunks/,
    ],
    [
      "conflicted item that is not an object",
      { conflicted: ["a"] },
      /conflicted/,
    ],
  ])("rejects %s", async (_name, patch, message) => {
    const root = rootWith({ ...VALID, ...patch });
    await expect(readState(root)).rejects.toThrow(ProvenanceError);
    await expect(readState(root)).rejects.toThrow(message);
  });

  it("rejects a state that is not an object or not JSON, and an unknown schema", async () => {
    for (const raw of ["[]", "null", "42", "{"]) {
      const root = makeTempDir();
      mkdirSync(join(root, ".aidlc-sync"));
      writeFileSync(statePath(root), raw);
      await expect(readState(root)).rejects.toThrow(ProvenanceError);
    }
    await expect(
      readState(rootWith({ ...VALID, schema: "other/v9" })),
    ).rejects.toThrow(ProvenanceError);
  });
});

describe("backup and restore (upgrade-state-validation, sync-symlink-refusal)", () => {
  function workTree(): { root: string; outside: string } {
    const root = makeTempDir();
    const outside = makeTempDir();
    mkdirSync(join(root, "dir"));
    writeFileSync(join(root, "dir", "a.txt"), "original\n");
    return { root, outside };
  }

  it("restores a backed-up file and removes a file that was absent", async () => {
    const { root } = workTree();
    expect(await backupOnce(root, "dir/a.txt")).toBe(true);
    writeFileSync(join(root, "dir", "a.txt"), "changed\n");
    writeFileSync(join(root, "dir", "new.txt"), "new\n");
    await restoreBackups(root, { ...VALID, absent: ["dir/new.txt"] });
    expect(readFileSync(join(root, "dir", "a.txt"), "utf8")).toBe("original\n");
    expect(existsSync(join(root, "dir", "new.txt"))).toBe(false);
  });

  it("refuses to remove an absent path that goes through a symlink and leaves the file there", async () => {
    const { root, outside } = workTree();
    writeFileSync(join(outside, "victim.txt"), "keep\n");
    symlinkSync(outside, join(root, "link"));
    await expect(
      restoreBackups(root, { ...VALID, absent: ["link/victim.txt"] }),
    ).rejects.toThrow(/symbolic link/);
    expect(readFileSync(join(outside, "victim.txt"), "utf8")).toBe("keep\n");
  });

  it("refuses to restore a backup into a path that goes through a symlink", async () => {
    const { root, outside } = workTree();
    mkdirSync(join(root, ".aidlc-sync", "upgrade", "backup", "link"), {
      recursive: true,
    });
    writeFileSync(
      join(root, ".aidlc-sync", "upgrade", "backup", "link", "f.txt"),
      "payload\n",
    );
    symlinkSync(outside, join(root, "link"));
    await expect(restoreBackups(root, VALID)).rejects.toThrow(/symbolic link/);
    expect(readdirSync(outside)).toEqual([]);
  });

  it("refuses to back up a file through a symlink", async () => {
    const { root, outside } = workTree();
    writeFileSync(join(outside, "secret.txt"), "secret\n");
    symlinkSync(outside, join(root, "link"));
    await expect(backupOnce(root, "link/secret.txt")).rejects.toThrow(
      /symbolic link/,
    );
    expect(existsSync(join(root, ".aidlc-sync", "upgrade"))).toBe(false);
  });

  it("refuses a symlinked working directory when writing the state or cleaning up", async () => {
    const { root, outside } = workTree();
    writeFileSync(join(outside, "keep.txt"), "keep\n");
    symlinkSync(outside, join(root, ".aidlc-sync"));
    await expect(writeState(root, VALID)).rejects.toThrow(/symbolic link/);
    await expect(cleanupUpgrade(root)).rejects.toThrow(/symbolic link/);
    expect(readdirSync(outside)).toEqual(["keep.txt"]);
  });

  it("does not follow a symlink inside the backup directory", async () => {
    const { root, outside } = workTree();
    writeFileSync(join(outside, "secret.txt"), "secret\n");
    const backup = join(root, ".aidlc-sync", "upgrade", "backup");
    mkdirSync(backup, { recursive: true });
    symlinkSync(join(outside, "secret.txt"), join(backup, "stolen.txt"));
    await expect(restoreBackups(root, VALID)).rejects.toThrow(/symbolic link/);
    expect(existsSync(join(root, "stolen.txt"))).toBe(false);
    expect(dirname(statePath(root))).toBe(join(root, ".aidlc-sync"));
  });
});
