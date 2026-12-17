import { existsSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runCli, type CliIo } from "../shared/cli.js";
import { cleanupTempDirs, makeTempDir } from "../shared/test-helpers.js";
import { createSyncCli, syncCliSpec } from "./cli.js";
import {
  ALL_PATCHES,
  createNpmStub,
  createUpstream,
  createWorkspace,
  fixtureTree,
  type Workspace,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

interface Result {
  code: number;
  out: string;
  err: string;
  json: Record<string, unknown>;
}

async function run(
  cwd: string,
  argv: string[],
  options: {
    env?: Record<string, string>;
    spec?: ReturnType<typeof createSyncCli>;
  } = {},
): Promise<Result> {
  let out = "";
  let err = "";
  const io: CliIo = {
    stdout: (text) => {
      out += text;
    },
    stderr: (text) => {
      err += text;
    },
    env: { ...process.env, ...options.env },
    cwd,
  };
  const code = await runCli(
    options.spec ?? createSyncCli({ resolveDependency: () => true }),
    argv,
    io,
  );
  let json: Record<string, unknown> = {};
  if (argv.includes("--json")) {
    json = JSON.parse(out) as Record<string, unknown>;
  }
  return { code, out, err, json };
}

const ws = (): Workspace => createWorkspace({ patches: ALL_PATCHES });
const INTRO = ".specsmd/aidlc/skills/intro.md";

describe("verify", () => {
  it("prints a JSON result with zero drift and exits 0", async () => {
    const w = ws();
    const result = await run(w.root, ["verify", "--json"]);
    expect(result.code).toBe(0);
    expect(result.json).toMatchObject({
      schema: "aidlc-sync/v1",
      command: "verify",
      ok: true,
      exit_code: 0,
      drift: [],
    });
    expect(result.json).not.toHaveProperty("exit");
  });

  it("works from a sub-directory of the work tree", async () => {
    const w = ws();
    const result = await run(join(w.root, "third_party/specsmd"), ["verify"]);
    expect(result.code).toBe(0);
  });

  it("exits 5 naming the pristine file", async () => {
    const w = ws();
    w.write("third_party/specsmd/aidlc/skills/outro.md", "changed\n");
    const result = await run(w.root, ["verify", "--json"]);
    expect(result.code).toBe(5);
    expect(JSON.stringify(result.json["pristine"])).toContain(
      "skills/outro.md",
    );
  });

  it("exits 4 with a drift entry and prints it in plain mode", async () => {
    const w = ws();
    w.write(INTRO, `${w.read(INTRO)}x\n`);
    const json = await run(w.root, ["verify", "--json"]);
    expect(json.code).toBe(4);
    expect(json.json["drift"]).toEqual([
      { path: INTRO, kind: "modified", patch_candidates: ["symbolic-ids"] },
    ]);
    const text = await run(w.root, ["verify"]);
    expect(text.code).toBe(4);
    expect(text.out).toContain(`modified ${INTRO}`);
    expect(text.out).toContain("symbolic-ids");
  });

  it("exits 6 for an overlay collision", async () => {
    const w = createWorkspace({
      patches: ALL_PATCHES,
      overlay: [".specsmd/aidlc/skills/**"],
    });
    const result = await run(w.root, ["verify"]);
    expect(result.code).toBe(6);
    expect(result.out).toContain(".specsmd/aidlc/skills/intro.md");
  });

  it("exits 5 with a message when the manifest is missing", async () => {
    const w = ws();
    unlinkSync(join(w.root, "third_party/specsmd/UPSTREAM.yaml"));
    const result = await run(w.root, ["verify"]);
    expect(result.code).toBe(5);
    expect(result.err).toContain("third_party/specsmd/UPSTREAM.yaml");
  });

  it("exits 5 outside a git work tree", async () => {
    const result = await run(makeTempDir("aidlc-nogit-"), ["verify"]);
    expect(result.code).toBe(5);
    expect(result.err).toMatch(/git work tree/);
  });
});

describe("status and doctor", () => {
  it("prints status as JSON", async () => {
    const w = ws();
    const result = await run(w.root, ["status", "--json"]);
    expect(result.code).toBe(0);
    expect(result.json).toMatchObject({
      drift: 0,
      pending_upgrade: null,
      patches: [
        { id: "symbolic-ids" },
        { id: "stale-paths" },
        { id: "agent-frontmatter" },
      ],
    });
  });

  it("prints status as text", async () => {
    const result = await run(ws().root, ["status"]);
    expect(result.out).toContain("symbolic-ids");
    expect(result.out).toContain("drift: 0");
  });

  it("doctor exits 5 when the script dependencies are not resolvable", async () => {
    const w = ws();
    const spec = createSyncCli({
      resolveDependency: () => false,
      nodeVersion: "22.0.0",
      gitVersion: () => Promise.resolve("2.47.0"),
    });
    const result = await run(w.root, ["doctor"], { spec });
    expect(result.code).toBe(5);
    expect(result.out).toContain("fs-extra");
    expect(result.out).toContain("js-yaml");
  });

  it("doctor exits 0 in a healthy environment", async () => {
    const w = ws();
    const spec = createSyncCli({
      resolveDependency: () => true,
      nodeVersion: "22.0.0",
      gitVersion: () => Promise.resolve("2.47.0"),
    });
    const result = await run(w.root, ["doctor", "--json"], { spec });
    expect(result.code).toBe(0);
    expect(result.json["problems"]).toEqual([]);
  });
});

describe("materialize and patch commands", () => {
  it("materialize --dry-run lists the planned writes; materialize rewrites a deleted file", async () => {
    const w = ws();
    unlinkSync(join(w.root, ".specsmd/aidlc/README.md"));
    const dry = await run(w.root, ["materialize", "--dry-run"]);
    expect(dry.code).toBe(0);
    expect(dry.out).toContain("create .specsmd/aidlc/README.md");
    expect(existsSync(join(w.root, ".specsmd/aidlc/README.md"))).toBe(false);
    const real = await run(w.root, ["materialize", "--json"]);
    expect(real.code).toBe(0);
    expect(real.json["written"]).toEqual([".specsmd/aidlc/README.md"]);
  });

  it("materialize exits 4 on drift and --force overwrites", async () => {
    const w = ws();
    w.write(INTRO, "edit\n");
    expect((await run(w.root, ["materialize"])).code).toBe(4);
    expect((await run(w.root, ["materialize", "--force"])).code).toBe(0);
    expect(w.read(INTRO)).toBe(w.targets[INTRO]);
  });

  it("patch list, record (repeated --files) and drop", async () => {
    const w = ws();
    const list = await run(w.root, ["patch", "list", "--json"]);
    expect((list.json["patches"] as { id: string }[]).map((p) => p.id)).toEqual(
      ["symbolic-ids", "stale-paths", "agent-frontmatter"],
    );
    w.write(".specsmd/aidlc/skills/outro.md", "# Outro skill\nedited\n");
    w.write(".specsmd/aidlc/README.md", "# Demo\nedited\n");
    const record = await run(w.root, [
      "patch",
      "record",
      "local-edits",
      "--files",
      ".specsmd/aidlc/skills/outro.md",
      "--files",
      ".specsmd/aidlc/README.md",
      "--summary",
      "Local wording",
      "--rationale",
      "Project style",
      "--json",
    ]);
    expect(record.code).toBe(0);
    expect(record.json["targets"]).toEqual([
      ".specsmd/aidlc/README.md",
      ".specsmd/aidlc/skills/outro.md",
    ]);
    expect((await run(w.root, ["verify"])).code).toBe(0);
    const drop = await run(w.root, ["patch", "drop", "local-edits", "--json"]);
    expect(drop.code).toBe(0);
    expect(drop.json["materialize_required"]).toBe(true);
  });

  it("patch record exits 2 for the earlier-patch rule", async () => {
    const w = ws();
    w.write(".claude/agents/specsmd-alpha-role.md", "changed\n");
    const result = await run(w.root, [
      "patch",
      "record",
      "stale-paths",
      "--files",
      ".claude/agents/specsmd-alpha-role.md",
    ]);
    expect(result.code).toBe(2);
    expect(result.err).toContain("agent-frontmatter");
  });
});

describe("upgrade command", () => {
  it("exits 2 for --source dir without --expect-tree and for --continue without a state", async () => {
    const w = ws();
    const noTree = await run(w.root, [
      "upgrade",
      "--ref",
      "v2",
      "--source",
      "dir",
      "--from",
      "/nonexistent",
    ]);
    expect(noTree.code).toBe(2);
    expect(noTree.err).toContain("--expect-tree");
    expect((await run(w.root, ["upgrade", "--continue"])).code).toBe(2);
    expect((await run(w.root, ["upgrade"])).code).toBe(2);
  });

  it("runs a dry run, a conflicting upgrade and --abort through the command line", async () => {
    const v2 = {
      ...fixtureTree(),
      "skills/intro.md": (fixtureTree()["skills/intro.md"] ?? "").replace(
        "Create intents under {NNN}-{intent-name} and keep names stable.",
        "Create every intent below the {NNN}-{intent-name} folder.",
      ),
    };
    const upstream = createUpstream({ v1: fixtureTree(), v2 });
    const w = createWorkspace({
      patches: ALL_PATCHES,
      repository: upstream.url,
    });
    const env = { PATH: `${createNpmStub({})}:${process.env["PATH"] ?? ""}` };
    const dry = await run(
      w.root,
      ["upgrade", "--ref", "v2", "--dry-run", "--json"],
      { env },
    );
    expect(dry.code).toBe(3);
    expect(dry.json["dry_run"]).toBe(true);
    const real = await run(w.root, ["upgrade", "--ref", "v2"], { env });
    expect(real.code).toBe(3);
    expect(real.out).toContain("symbolic-ids");
    expect(real.out).toContain(INTRO);
    const status = await run(w.root, ["status", "--json"], { env });
    expect(
      (status.json["pending_upgrade"] as { pending_patch: string })
        .pending_patch,
    ).toBe("symbolic-ids");
    const abort = await run(w.root, ["upgrade", "--abort"], { env });
    expect(abort.code).toBe(0);
    expect((await run(w.root, ["verify"], { env })).code).toBe(0);
  });
});

describe("usage", () => {
  it("exits 2 for an unknown command and a missing sub-command", async () => {
    const w = ws();
    expect((await run(w.root, ["frobnicate"])).code).toBe(2);
    expect((await run(w.root, ["patch"])).code).toBe(2);
  });

  it("prints help with every command", async () => {
    const result = await run(ws().root, ["--help"]);
    expect(result.code).toBe(0);
    for (const name of [
      "status",
      "verify",
      "doctor",
      "materialize",
      "patch",
      "upgrade",
    ]) {
      expect(result.out).toContain(name);
    }
  });

  it("exports a default specification", () => {
    expect(syncCliSpec.name).toBe("aidlc-sync");
  });
});
