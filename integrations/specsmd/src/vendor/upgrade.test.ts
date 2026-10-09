import {
  existsSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { UsageError } from "../shared/errors.js";
import {
  cleanupTempDirs,
  makeTempDir,
  writeFiles,
} from "../shared/test-helpers.js";
import { SYNC_EXIT } from "../shared/exit-codes.js";
import { listPatches } from "./patch-ops.js";
import { CollisionError, ProvenanceError } from "./sync-errors.js";
import {
  ALL_PATCHES,
  createNpmStub,
  createUpstream,
  createWorkspace,
  fixtureTree,
  snapshot,
  type Files,
  type Workspace,
} from "./test-helpers.js";
import { upgrade, type UpgradeOptions } from "./upgrade.js";
import { verify } from "./verify.js";

afterEach(cleanupTempDirs);

const INTRO = ".specsmd/aidlc/skills/intro.md";
const ROLE = ".claude/agents/specsmd-alpha-role.md";
const COMMAND = ".claude/commands/specsmd-alpha-role.md";
const BANK = ".specsmd/aidlc/memory-bank.yaml";
const always = (): boolean => true;
const check = (ws: Workspace) =>
  verify({ root: ws.root, resolveDependency: always });

// EN: Upstream variants of the synthetic flow.
// RU: Варианты upstream синтетического потока.
function withEdits(
  edits: Record<string, (text: string) => string>,
  extra: Files = {},
  remove: string[] = [],
): Files {
  const files = { ...fixtureTree() };
  for (const [path, edit] of Object.entries(edits)) {
    files[path] = edit(files[path] ?? "");
  }
  const kept = Object.fromEntries(
    Object.entries(files).filter(([path]) => !remove.includes(path)),
  );
  return { ...kept, ...extra };
}

const cleanV2 = (): Files =>
  withEdits(
    {
      "skills/intro.md": (t) =>
        t
          .replace("# Intro skill\n", "# Intro skill\nNote: added upstream.\n")
          .replace(
            "Step 12: do the documented thing number 12.",
            "Step 12: reworded upstream.",
          ),
      "skills/outro.md": (t) => `${t}Archive the notes.\n`,
      "README.md": (t) => `${t}Version two.\n`,
    },
    { "skills/new.md": "# New skill\n" },
    ["scripts/run.cjs"],
  );

const conflictV2 = (): Files =>
  withEdits({
    "skills/intro.md": (t) =>
      t.replace(
        "Create intents under {NNN}-{intent-name} and keep names stable.",
        "Create every intent below the {NNN}-{intent-name} folder.",
      ),
    "skills/outro.md": (t) => `${t}Archive the notes.\n`,
  });

const roleConflictV2 = (): Files =>
  withEdits({
    "commands/alpha-role.md": (t) =>
      t
        .replace(
          "description: Alpha role entry point",
          "description: Alpha role, second edition",
        )
        .replace(
          "Read src/flows/aidlc/agents/alpha-role.md completely and follow it.",
          "Open src/flows/aidlc/agents/alpha-role.md and obey it.",
        ),
  });

interface Setup {
  ws: Workspace;
  url: string;
  commits: Record<string, string>;
  trees: Record<string, string>;
  env: Record<string, string>;
}

function setup(
  v2: Files,
  npm: Parameters<typeof createNpmStub>[0] = {},
): Setup {
  const upstream = createUpstream({ v1: fixtureTree(), v2 });
  const ws = createWorkspace({
    patches: ALL_PATCHES,
    repository: upstream.url,
    commit: upstream.commits["v1"] ?? "",
  });
  const stub = createNpmStub(npm);
  return {
    ws,
    url: upstream.url,
    commits: upstream.commits,
    trees: upstream.trees,
    env: { PATH: `${stub}:${process.env["PATH"] ?? ""}` },
  };
}

function options(
  s: Setup,
  extra: Partial<UpgradeOptions> = {},
): UpgradeOptions {
  return { root: s.ws.root, ref: "v2", source: "git", env: s.env, ...extra };
}

const vendorSnapshot = (ws: Workspace) =>
  Object.fromEntries(
    Object.entries(snapshot(ws.root)).filter(([path]) =>
      path.startsWith("vendor/"),
    ),
  );

describe("upgrade: clean rebase (git source)", () => {
  it("updates pristine, manifest and targets, keeps patches applied and verify exits 0", async () => {
    const s = setup(cleanV2());
    const report = await upgrade(options(s));
    expect(report.exit).toBe(0);
    expect(report.version).toBe("2");
    expect(report.patches.map((p) => `${p.id}:${p.status}`)).toEqual([
      "symbolic-ids:clean",
      "stale-paths:clean",
      "agent-frontmatter:clean",
    ]);
    expect(report.verify_exit).toBe(0);
    const verified = await check(s.ws);
    expect(verified.exit).toBe(0);
    expect(verified.pristine.tree.actual).toBe(s.trees["v2"]);
    const intro = s.ws.read(INTRO);
    expect(intro).toContain("Note: added upstream.");
    expect(intro).toContain("Step 12: reworded upstream.");
    expect(intro).toContain("{intent-slug}");
    expect(intro).toContain("{unit-slug}-{bolt-slug}");
    expect(s.ws.read(".specsmd/aidlc/skills/new.md")).toBe("# New skill\n");
    expect(existsSync(join(s.ws.root, ".specsmd/aidlc/scripts/run.cjs"))).toBe(
      false,
    );
    expect(
      existsSync(join(s.ws.root, "third_party/specsmd/aidlc/root-file.txt")),
    ).toBe(false);
    expect(s.ws.read(".specsmd/aidlc/README.md")).toContain("Version two.");
    expect(s.ws.read(ROLE)).toContain("name: specsmd-alpha-role");
    const manifest = s.ws.read("third_party/specsmd/UPSTREAM.yaml");
    expect(manifest).toContain('ref: "v2"');
    expect(manifest).toContain(s.commits["v2"] ?? "?");
    expect(manifest).toContain("# RU: Манифест фикстуры.");
    expect(s.ws.read(".specsmd/manifest.yaml")).toContain("version: '2'");
    expect(existsSync(join(s.ws.root, ".aidlc-sync"))).toBe(false);
    expect((await listPatches(s.ws.root)).map((p) => p.id)).toEqual([
      "symbolic-ids",
      "stale-paths",
      "agent-frontmatter",
    ]);
  });

  it("warns when the registry cannot confirm the commit", async () => {
    const s = setup(cleanV2());
    const report = await upgrade(options(s));
    expect(report.warnings.join("\n")).toMatch(/npm/);
  });

  it("records the npm checksum and verifies gitHead when the registry is reachable", async () => {
    const upstream = createUpstream({ v1: fixtureTree(), v2: cleanV2() });
    const ws = createWorkspace({
      patches: ALL_PATCHES,
      repository: upstream.url,
    });
    const stub = createNpmStub({
      "2": { files: cleanV2(), gitHead: upstream.commits["v2"] ?? "" },
    });
    const report = await upgrade({
      root: ws.root,
      ref: "v2",
      env: { PATH: `${stub}:${process.env["PATH"] ?? ""}` },
    });
    expect(report.exit).toBe(0);
    expect(report.warnings).toEqual([]);
    expect(ws.read("third_party/specsmd/UPSTREAM.yaml")).toMatch(
      /tarball_shasum: "?[0-9a-f]{40}/,
    );
  });

  it("exits 5 and writes nothing when the tag moved (commit differs from the registry gitHead)", async () => {
    const s = setup(cleanV2(), {
      "2": { files: cleanV2(), gitHead: "9".repeat(40) },
    });
    const before = snapshot(s.ws.root);
    await expect(upgrade(options(s))).rejects.toThrow(ProvenanceError);
    expect(snapshot(s.ws.root)).toEqual(before);
  });

  it("refuses git older than 2.40 with a version message (exit 5)", async () => {
    const s = setup(cleanV2());
    const attempt = upgrade(
      options(s, { gitVersion: () => Promise.resolve("2.30.1") }),
    );
    await expect(attempt).rejects.toThrow(ProvenanceError);
    await expect(attempt).rejects.toThrow(/2\.30\.1.*2\.40/);
  });

  it("leaves the work tree untouched when writing fails midway", async () => {
    const s = setup(cleanV2());
    const before = snapshot(s.ws.root);
    let staged = 0;
    await expect(
      upgrade(
        options(s, {
          onStaged: () => {
            staged += 1;
            if (staged === 4) {
              throw new Error("no space left on device");
            }
          },
        }),
      ),
    ).rejects.toThrow("no space left on device");
    expect(snapshot(s.ws.root)).toEqual(before);
  });

  it("refuses an upstream file that collides with an overlay glob (exit 6) before writing", async () => {
    const s = setup({ ...cleanV2(), "templates/own.md": "# conflicting\n" });
    const before = snapshot(s.ws.root);
    await expect(upgrade(options(s))).rejects.toThrow(CollisionError);
    expect(snapshot(s.ws.root)).toEqual(before);
  });

  it("drops a patch file that became empty because upstream applied the same change", async () => {
    const patched = withEdits({
      "memory-bank.yaml": (t) =>
        t.replace("{NNN}-{intent-name}", "{intent-slug}"),
      "skills/intro.md": (t) => t.replace("Step 3:", "Step 3 (upstream):"),
    });
    const s = setup(patched);
    const report = await upgrade(options(s));
    expect(report.exit).toBe(0);
    const entry = (await listPatches(s.ws.root)).find(
      (p) => p.id === "symbolic-ids",
    );
    expect(entry?.targets).toEqual([INTRO]);
    expect((await check(s.ws)).exit).toBe(0);
  });

  it("removes a patch that no longer has any target and reports it", async () => {
    const absorbed = withEdits({
      "commands/alpha-role.md": (t) =>
        t
          .replace(
            "Read src/flows/aidlc/agents/",
            "Read .specsmd/aidlc/agents/",
          )
          .replace(
            "description: Alpha role entry point",
            "name: specsmd-alpha-role\ndescription: Alpha role entry point",
          ),
    });
    const s = setup(absorbed);
    const report = await upgrade(options(s));
    expect(report.exit).toBe(0);
    expect(report.dropped_patches).toEqual(
      expect.arrayContaining(["stale-paths", "agent-frontmatter"]),
    );
    expect((await check(s.ws)).exit).toBe(0);
  });
});

describe("upgrade: conflicts", () => {
  it("exits 3, writes diff3 markers, saves the state and leaves vendor/ unchanged", async () => {
    const s = setup(conflictV2());
    const vendorBefore = vendorSnapshot(s.ws);
    const readmeBefore = s.ws.read(".specsmd/aidlc/README.md");
    const report = await upgrade(options(s));
    expect(report.exit).toBe(SYNC_EXIT.CONFLICT);
    expect(report.pending_patch).toBe("symbolic-ids");
    expect(report.conflicted).toEqual([
      { path: INTRO, kind: "content", hunks: 1 },
    ]);
    const intro = s.ws.read(INTRO);
    expect(intro).toContain("<<<<<<< patched");
    expect(intro).toContain("||||||| base");
    expect(intro).toContain(">>>>>>> upstream");
    const state = JSON.parse(
      readFileSync(join(s.ws.root, ".aidlc-sync/state.json"), "utf8"),
    ) as Record<string, unknown>;
    expect(state["pending"]).toBe("symbolic-ids");
    expect(state["ref"]).toBe("v2");
    expect(vendorSnapshot(s.ws)).toEqual(vendorBefore);
    expect(s.ws.read(".specsmd/aidlc/README.md")).toBe(readmeBefore);
    expect(s.ws.read(".specsmd/aidlc/skills/outro.md")).not.toContain(
      "Archive the notes.",
    );
  });

  it("--continue rejects unresolved markers (exit 3) and keeps the state", async () => {
    const s = setup(conflictV2());
    await upgrade(options(s));
    const report = await upgrade({
      root: s.ws.root,
      continue: true,
      env: s.env,
    });
    expect(report.exit).toBe(3);
    expect(report.conflicted.map((c) => c.path)).toEqual([INTRO]);
    expect(existsSync(join(s.ws.root, ".aidlc-sync/state.json"))).toBe(true);
  });

  it("--continue re-records the pending patch from the resolved files and rebases the rest", async () => {
    const s = setup(conflictV2());
    await upgrade(options(s));
    const intro = fixtureTree()["skills/intro.md"] ?? "";
    const resolved = intro
      .replace(
        "Create intents under {NNN}-{intent-name} and keep names stable.",
        "Create every intent below the {intent-slug} folder.",
      )
      .replace("{BBB}-{unit-name}", "{unit-slug}-{bolt-slug}");
    s.ws.write(INTRO, resolved);
    const report = await upgrade({
      root: s.ws.root,
      continue: true,
      env: s.env,
    });
    expect(report.exit).toBe(0);
    expect(report.verify_exit).toBe(0);
    expect(s.ws.read(INTRO)).toBe(resolved);
    expect(s.ws.read(".specsmd/aidlc/skills/outro.md")).toContain(
      "Archive the notes.",
    );
    expect(existsSync(join(s.ws.root, ".aidlc-sync/state.json"))).toBe(false);
    expect(existsSync(join(s.ws.root, ".aidlc-sync"))).toBe(false);
    expect((await check(s.ws)).exit).toBe(0);
    expect(
      s.ws.read("third_party/specsmd/patches/symbolic-ids.patch"),
    ).toContain("+Create every intent below the {intent-slug} folder.");
  });

  it("--abort restores every touched file and deletes the state", async () => {
    const s = setup(conflictV2());
    const before = snapshot(s.ws.root);
    await upgrade(options(s));
    const report = await upgrade({ root: s.ws.root, abort: true, env: s.env });
    expect(report.exit).toBe(0);
    expect(report.mode).toBe("abort");
    expect(snapshot(s.ws.root)).toEqual(before);
  });

  it("--abort refuses a state that lists a path outside the repository and deletes nothing", async () => {
    const s = setup(conflictV2());
    await upgrade(options(s));
    const victim = join(s.ws.root, "..", "victim.txt");
    writeFileSync(victim, "keep\n");
    try {
      const statePath = join(s.ws.root, ".aidlc-sync/state.json");
      const state = JSON.parse(readFileSync(statePath, "utf8")) as {
        absent: string[];
      };
      state.absent.push("../victim.txt");
      writeFileSync(statePath, JSON.stringify(state));
      await expect(
        upgrade({ root: s.ws.root, abort: true, env: s.env }),
      ).rejects.toThrow(ProvenanceError);
      expect(readFileSync(victim, "utf8")).toBe("keep\n");
      await expect(
        upgrade({ root: s.ws.root, continue: true, env: s.env }),
      ).rejects.toThrow(ProvenanceError);
    } finally {
      rmSync(victim, { force: true });
    }
  });

  it("stops at the first of two conflicting patches that touch the same file and processes the next after --continue", async () => {
    const s = setup(roleConflictV2());
    const first = await upgrade(options(s));
    expect(first.exit).toBe(3);
    expect(first.pending_patch).toBe("stale-paths");
    expect(first.patches.map((p) => p.id)).toEqual([
      "symbolic-ids",
      "stale-paths",
    ]);
    expect(first.conflicted.map((c) => c.path).sort()).toEqual([ROLE, COMMAND]);
    const commandResolved =
      "---\ndescription: Alpha role, second edition\n---\n\nOpen .specsmd/aidlc/agents/alpha-role.md and obey it.\n\nSteps:\n\n1. Load the context.\n2. Route the request.\n3. Report the result.\n4. Wait for the next request.\n5. Keep answers short.\n6. Never skip a checkpoint.\n7. Record decisions.\n8. Close the session.\n";
    s.ws.write(COMMAND, commandResolved);
    s.ws.write(ROLE, commandResolved);
    const second = await upgrade({
      root: s.ws.root,
      continue: true,
      env: s.env,
    });
    expect(second.exit).toBe(3);
    expect(second.pending_patch).toBe("agent-frontmatter");
    s.ws.write(
      ROLE,
      commandResolved.replace(
        "---\ndescription",
        "---\nname: specsmd-alpha-role\ndescription",
      ),
    );
    const third = await upgrade({
      root: s.ws.root,
      continue: true,
      env: s.env,
    });
    expect(third.exit).toBe(0);
    expect((await check(s.ws)).exit).toBe(0);
    expect(s.ws.read(ROLE)).toContain("name: specsmd-alpha-role");
  });

  it("reports an upstream deletion of a patched file as deleted-upstream and drops it on --continue", async () => {
    const s = setup(withEdits({}, {}, ["memory-bank.yaml"]));
    const report = await upgrade(options(s));
    expect(report.exit).toBe(3);
    expect(report.conflicted).toEqual([
      { path: BANK, kind: "deleted-upstream", hunks: 0 },
    ]);
    expect(s.ws.read(BANK)).toContain("{intent-slug}");
    unlinkSync(join(s.ws.root, BANK));
    const done = await upgrade({ root: s.ws.root, continue: true, env: s.env });
    expect(done.exit).toBe(0);
    expect(
      (await listPatches(s.ws.root)).find((p) => p.id === "symbolic-ids")
        ?.targets,
    ).toEqual([INTRO]);
    expect(existsSync(join(s.ws.root, BANK))).toBe(false);
    expect((await check(s.ws)).exit).toBe(0);
  });

  it("refuses to start a second upgrade while a state exists, and --continue/--abort without a state", async () => {
    const s = setup(conflictV2());
    await expect(
      upgrade({ root: s.ws.root, continue: true, env: s.env }),
    ).rejects.toThrow(UsageError);
    await expect(
      upgrade({ root: s.ws.root, abort: true, env: s.env }),
    ).rejects.toThrow(UsageError);
    await upgrade(options(s));
    await expect(upgrade(options(s))).rejects.toThrow(/--continue|--abort/);
  });
});

describe("upgrade: --dry-run", () => {
  it("prints added, removed, changed files and per-patch status and writes nothing", async () => {
    const s = setup(cleanV2());
    const before = snapshot(s.ws.root);
    const report = await upgrade(options(s, { dryRun: true }));
    expect(report.exit).toBe(0);
    expect(report.dry_run).toBe(true);
    expect(report.added).toEqual(["skills/new.md"]);
    expect(report.removed).toEqual(["scripts/run.cjs"]);
    expect(report.changed).toEqual([
      "README.md",
      "skills/intro.md",
      "skills/outro.md",
    ]);
    expect(report.patches.every((p) => p.status === "clean")).toBe(true);
    expect(snapshot(s.ws.root)).toEqual(before);
  });

  it("reports conflicts of every patch with exit 3 and no state", async () => {
    const s = setup(conflictV2());
    const before = snapshot(s.ws.root);
    const report = await upgrade(options(s, { dryRun: true }));
    expect(report.exit).toBe(3);
    expect(report.patches[0]).toMatchObject({
      id: "symbolic-ids",
      status: "conflict",
    });
    expect(report.patches.slice(1).every((p) => p.status === "clean")).toBe(
      true,
    );
    expect(snapshot(s.ws.root)).toEqual(before);
  });
});

describe("upgrade: drift", () => {
  it("is refused without --allow-drift (exit 4) and writes nothing", async () => {
    const s = setup(cleanV2());
    s.ws.write(".specsmd/aidlc/skills/outro.md", "# Outro skill\nhand edit\n");
    const before = snapshot(s.ws.root);
    const report = await upgrade(options(s));
    expect(report.exit).toBe(4);
    expect(report.drift.map((d) => d.path)).toEqual([
      ".specsmd/aidlc/skills/outro.md",
    ]);
    expect(snapshot(s.ws.root)).toEqual(before);
  });

  it("merges drifted files as the local side with --allow-drift and reports them", async () => {
    const s = setup(cleanV2());
    const edited = fixtureTree()["skills/outro.md"]?.replace(
      "# Outro skill",
      "# Outro skill (local)",
    ) as string;
    s.ws.write(".specsmd/aidlc/skills/outro.md", edited);
    const report = await upgrade(options(s, { allowDrift: true }));
    expect(report.exit).toBe(0);
    expect(report.drift.map((d) => d.path)).toEqual([
      ".specsmd/aidlc/skills/outro.md",
    ]);
    expect(s.ws.read(".specsmd/aidlc/skills/outro.md")).toBe(
      `${edited}Archive the notes.\n`,
    );
    expect(report.verify_exit).toBe(4);
  });

  it("writes markers for a drift merge conflict and resolves it with --continue", async () => {
    const s = setup(cleanV2());
    s.ws.write(
      ".specsmd/aidlc/skills/outro.md",
      "# Outro skill\n\nSummarize the work.\nHand over the result.\nClose the loop.\nlocal tail\n",
    );
    const first = await upgrade(options(s, { allowDrift: true }));
    expect(first.exit).toBe(3);
    expect(first.conflicted).toEqual([
      { path: ".specsmd/aidlc/skills/outro.md", kind: "drift", hunks: 1 },
    ]);
    expect(first.pending_patch).toBeNull();
    s.ws.write(
      ".specsmd/aidlc/skills/outro.md",
      "# Outro skill\n\nSummarize the work.\nHand over the result.\nClose the loop.\nlocal tail\nArchive the notes.\n",
    );
    const second = await upgrade({
      root: s.ws.root,
      continue: true,
      env: s.env,
    });
    expect(second.exit).toBe(0);
    expect(s.ws.read(".specsmd/aidlc/skills/outro.md")).toContain(
      "local tail\nArchive the notes.\n",
    );
  });
});

describe("upgrade: npm source", () => {
  it("verifies shasum, integrity and gitHead and upgrades", async () => {
    const s = setup(cleanV2(), {
      "2": { files: cleanV2(), gitHead: "a".repeat(40) },
    });
    const report = await upgrade(options(s, { source: "npm" }));
    expect(report.exit).toBe(0);
    expect((await check(s.ws)).exit).toBe(0);
    expect(s.ws.read("third_party/specsmd/UPSTREAM.yaml")).toContain(
      "a".repeat(40),
    );
  });

  it.each(["shasum", "integrity", "gitHead"] as const)(
    "exits 5 and writes nothing for a tampered %s",
    async (tamper) => {
      const s = setup(cleanV2(), {
        "2": { files: cleanV2(), gitHead: "a".repeat(40), tamper },
      });
      const before = snapshot(s.ws.root);
      await expect(upgrade(options(s, { source: "npm" }))).rejects.toThrow(
        ProvenanceError,
      );
      expect(snapshot(s.ws.root)).toEqual(before);
    },
  );
});

describe("upgrade: dir source", () => {
  function sourceDir(files: Files): string {
    const dir = makeTempDir("aidlc-src-");
    writeFiles(dir, files);
    return dir;
  }

  it("exits 2 without --expect-tree", async () => {
    const s = setup(cleanV2());
    const from = sourceDir(cleanV2());
    await expect(upgrade(options(s, { source: "dir", from }))).rejects.toThrow(
      UsageError,
    );
    await expect(upgrade(options(s, { source: "dir" }))).rejects.toThrow(
      UsageError,
    );
  });

  it("exits 5 when the computed tree differs from --expect-tree", async () => {
    const s = setup(cleanV2());
    const from = sourceDir(cleanV2());
    const before = snapshot(s.ws.root);
    await expect(
      upgrade(options(s, { source: "dir", from, expectTree: "1".repeat(40) })),
    ).rejects.toThrow(ProvenanceError);
    expect(snapshot(s.ws.root)).toEqual(before);
  });

  it("upgrades from a directory whose tree id is confirmed", async () => {
    const s = setup(cleanV2());
    const from = sourceDir(cleanV2());
    const report = await upgrade(
      options(s, { source: "dir", from, expectTree: s.trees["v2"] ?? "" }),
    );
    expect(report.exit).toBe(0);
    expect((await check(s.ws)).exit).toBe(0);
  });
});

describe("upgrade: dir source excludes .git (upgrade-source-dir-excludes-git)", () => {
  function sourceDir(files: Files): string {
    const dir = makeTempDir("aidlc-src-");
    writeFiles(dir, files);
    return dir;
  }

  it("does not copy a .git directory into the pristine copy or the manifest", async () => {
    const s = setup(cleanV2());
    const from = sourceDir({
      ...cleanV2(),
      ".git/HEAD": "ref: refs/heads/main\n",
      ".git/objects/aa/bb": "object\n",
    });
    const report = await upgrade(
      options(s, { source: "dir", from, expectTree: s.trees["v2"] ?? "" }),
    );
    expect(report.exit).toBe(0);
    expect(existsSync(join(s.ws.root, "third_party/specsmd/aidlc/.git"))).toBe(
      false,
    );
    expect(s.ws.read("third_party/specsmd/UPSTREAM.yaml")).not.toContain(
      ".git/",
    );
    expect((await check(s.ws)).exit).toBe(0);
  });

  it("skips a .git file of a linked work tree as well", async () => {
    const s = setup(cleanV2());
    const from = sourceDir({
      ...cleanV2(),
      ".git": "gitdir: /elsewhere\n",
    });
    const report = await upgrade(
      options(s, { source: "dir", from, expectTree: s.trees["v2"] ?? "" }),
    );
    expect(report.exit).toBe(0);
    expect(existsSync(join(s.ws.root, "third_party/specsmd/aidlc/.git"))).toBe(
      false,
    );
  });

  it("leaves a source without .git unchanged", async () => {
    const s = setup(cleanV2());
    const from = sourceDir(cleanV2());
    const report = await upgrade(
      options(s, { source: "dir", from, expectTree: s.trees["v2"] ?? "" }),
    );
    expect(report.exit).toBe(0);
  });
});

describe("upgrade: argument validation", () => {
  it("requires --ref to start", async () => {
    const s = setup(cleanV2());
    await expect(upgrade({ root: s.ws.root, env: s.env })).rejects.toThrow(
      UsageError,
    );
  });

  it("rejects --ref together with --continue or --abort", async () => {
    const s = setup(cleanV2());
    await expect(
      upgrade({ root: s.ws.root, ref: "v2", continue: true, env: s.env }),
    ).rejects.toThrow(UsageError);
    await expect(
      upgrade({ root: s.ws.root, continue: true, abort: true, env: s.env }),
    ).rejects.toThrow(UsageError);
  });

  it("rejects a ref that looks like an option", async () => {
    const s = setup(cleanV2());
    await expect(
      upgrade({ root: s.ws.root, ref: "--upload-pack=x", env: s.env }),
    ).rejects.toThrow(UsageError);
  });
});
