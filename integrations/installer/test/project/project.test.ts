// EN: Tests of the project scope: install, upgrade and the .gitignore block (stories project-install,
// EN: project-upgrade, gitignore-block).
// RU: Тесты проектного скоупа: установка, обновление и блок .gitignore (истории project-install,
// RU: project-upgrade, gitignore-block).
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { loadManifest } from "../../src/cli/manifest.js";
import {
  PROJECT_EXIT,
  projectInstall,
  projectUpgrade,
  type ProjectCommandOptions,
} from "../../src/project/commands.js";
import {
  BLOCK_BEGIN,
  BLOCK_END,
  GitignoreBlockError,
  IGNORE_ENTRIES,
  applyGitignoreBlock,
} from "../../src/project/gitignore.js";
import {
  INSTALL_MANIFEST_PATH,
  InstallManifestError,
  hashBytes,
  parseInstallManifest,
  readInstallManifest,
  resolveTarget,
} from "../../src/project/install-manifest.js";
import { MANIFEST_PATH, REPO_ROOT } from "../cli/paths.js";

interface Fixture {
  readonly root: string;
  readonly templates: string;
  readonly lines: string[];
}

let base = "";

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "clodus-project-"));
});
afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

function putTemplates(
  templates: string,
  entries: { target: string; kind: string; text?: string }[],
): void {
  rmSync(templates, { recursive: true, force: true });
  mkdirSync(templates, { recursive: true });
  const manifest = entries.map(({ target, kind }) => ({
    ...(kind === "overlay-dir" ? {} : { source: `src/${target}` }),
    target,
    kind,
  }));
  writeFileSync(join(templates, "manifest.json"), JSON.stringify({ entries: manifest }));
  for (const { target, kind, text } of entries) {
    if (kind !== "overlay-dir") {
      mkdirSync(dirname(join(templates, target)), { recursive: true });
      writeFileSync(join(templates, target), text ?? `template ${target}\n`);
    }
  }
}

function fixture(git = true): Fixture {
  const root = join(base, "project");
  mkdirSync(root);
  if (git) {
    execFileSync("git", ["init", "-q"], { cwd: root });
  }
  const templates = join(base, "templates");
  putTemplates(templates, [
    { target: ".specsmd/a.md", kind: "managed", text: "a v1\n" },
    { target: ".specsmd/b.md", kind: "managed", text: "b v1\n" },
    { target: "CLAUDE.md", kind: "seed", text: "claude v1\n" },
    { target: "AGENTS.md", kind: "seed", text: "agents v1\n" },
    { target: ".claude/skills", kind: "overlay-dir" },
  ]);
  return { root, templates, lines: [] };
}

function opts(f: Fixture, over: Partial<ProjectCommandOptions> = {}): ProjectCommandOptions {
  return {
    projectRoot: f.root,
    force: false,
    dryRun: false,
    clients: ["claude"],
    packageVersion: "1.0.0",
    templatesRoot: f.templates,
    out: (line) => f.lines.push(line),
    ...over,
  };
}

const read = (f: Fixture, p: string): string => readFileSync(join(f.root, p), "utf8");

describe("project-install", () => {
  test("AC-1 writes managed and seed files in a git repository", async () => {
    const f = fixture();
    expect(await projectInstall(opts(f))).toBe(PROJECT_EXIT.ok);
    expect(read(f, ".specsmd/a.md")).toBe("a v1\n");
    expect(read(f, "CLAUDE.md")).toBe("claude v1\n");
  });

  test("AC-1 refuses outside a git repository with a distinct exit code", async () => {
    const f = fixture(false);
    expect(await projectInstall(opts(f))).toBe(PROJECT_EXIT.notGitRepository);
    expect(existsSync(join(f.root, ".specsmd"))).toBe(false);
    expect(PROJECT_EXIT.notGitRepository).not.toBe(PROJECT_EXIT.error);
  });

  test("AC-2 keeps a differing managed file and reports it, --force overwrites", async () => {
    const f = fixture();
    mkdirSync(join(f.root, ".specsmd"));
    writeFileSync(join(f.root, ".specsmd/a.md"), "mine\n");
    await projectInstall(opts(f));
    expect(read(f, ".specsmd/a.md")).toBe("mine\n");
    expect(f.lines.join("\n")).toContain("kept (modified locally): .specsmd/a.md");
    await projectInstall(opts(f, { force: true }));
    expect(read(f, ".specsmd/a.md")).toBe("a v1\n");
  });

  test("AC-2 seed files are written only when absent, even with --force; overlay dirs are not written", async () => {
    const f = fixture();
    writeFileSync(join(f.root, "CLAUDE.md"), "mine\n");
    await projectInstall(opts(f, { force: true }));
    expect(read(f, "CLAUDE.md")).toBe("mine\n");
    expect(existsSync(join(f.root, ".claude/skills"))).toBe(false);
  });

  test("AC-3 writes the install manifest, not ignored; AGENTS.md only for codex", async () => {
    const f = fixture();
    await projectInstall(opts(f));
    expect(existsSync(join(f.root, "AGENTS.md"))).toBe(false);
    const manifest = readInstallManifest(f.root);
    expect(manifest?.version).toBe("1.0.0");
    expect(manifest?.files[".specsmd/a.md"]?.hash).toBe(hashBytes(Buffer.from("a v1\n")));
    expect(manifest?.files["AGENTS.md"]).toBeUndefined();
    // EN: `git check-ignore` exits 1 when the path is not ignored.
    // RU: `git check-ignore` завершается с кодом 1, когда путь не игнорируется.
    expect(() =>
      execFileSync("git", ["check-ignore", "-q", INSTALL_MANIFEST_PATH], {
        cwd: f.root,
      }),
    ).toThrow();
    expect(() =>
      execFileSync("git", ["check-ignore", "-q", "CLAUDE.local.md"], {
        cwd: f.root,
      }),
    ).not.toThrow();
  });

  test("AC-3 AGENTS.md is written with the codex client", async () => {
    const f = fixture();
    await projectInstall(opts(f, { clients: ["claude", "codex"] }));
    expect(read(f, "AGENTS.md")).toBe("agents v1\n");
  });

  test("AC-4 a repeated install changes nothing", async () => {
    const f = fixture();
    await projectInstall(opts(f));
    const before = read(f, INSTALL_MANIFEST_PATH);
    const mtime = statSync(join(f.root, INSTALL_MANIFEST_PATH)).mtimeMs;
    f.lines.length = 0;
    expect(await projectInstall(opts(f))).toBe(0);
    expect(f.lines).toEqual(["no changes"]);
    expect(read(f, INSTALL_MANIFEST_PATH)).toBe(before);
    expect(statSync(join(f.root, INSTALL_MANIFEST_PATH)).mtimeMs).toBe(mtime);
  });

  test("keeps the file mode of the template", async () => {
    const f = fixture();
    chmodSync(join(f.templates, ".specsmd/b.md"), 0o755);
    await projectInstall(opts(f));
    expect(statSync(join(f.root, ".specsmd/b.md")).mode & 0o777).toBe(0o755);
  });

  test("dry run writes nothing", async () => {
    const f = fixture();
    await projectInstall(opts(f, { dryRun: true }));
    expect(existsSync(join(f.root, ".specsmd"))).toBe(false);
    expect(existsSync(join(f.root, ".gitignore"))).toBe(false);
    expect(f.lines).toContain("would create: .specsmd/a.md");
  });

  test("installs the real template set", async () => {
    const f = fixture();
    const real = join(base, "real");
    mkdirSync(real);
    for (const { source, target } of loadManifest(MANIFEST_PATH).entries.flatMap((e) =>
      e.source === undefined ? [] : [{ source: e.source, target: e.target }],
    )) {
      mkdirSync(dirname(join(real, target)), { recursive: true });
      cpSync(join(REPO_ROOT, source), join(real, target));
    }
    cpSync(MANIFEST_PATH, join(real, "manifest.json"));
    expect(await projectInstall(opts(f, { templatesRoot: real }))).toBe(0);
    expect(existsSync(join(f.root, ".claude/settings.json"))).toBe(true);
    expect(existsSync(join(f.root, "memory-bank/git.yaml"))).toBe(true);
    expect(await projectInstall(opts(f, { templatesRoot: real }))).toBe(0);
    expect(f.lines.at(-1)).toBe("no changes");
  });
});

describe("project-upgrade", () => {
  test("refuses without an install manifest", async () => {
    const f = fixture();
    expect(await projectUpgrade(opts(f))).toBe(PROJECT_EXIT.notInstalled);
  });

  test("refuses outside git", async () => {
    const g = fixture(false);
    expect(await projectUpgrade(opts(g))).toBe(PROJECT_EXIT.notGitRepository);
  });

  test("AC-1 replaces unmodified managed files, keeps modified ones with a diff command", async () => {
    const f = fixture();
    await projectInstall(opts(f));
    writeFileSync(join(f.root, ".specsmd/b.md"), "mine\n");
    putTemplates(f.templates, [
      { target: ".specsmd/a.md", kind: "managed", text: "a v2\n" },
      { target: ".specsmd/b.md", kind: "managed", text: "b v2\n" },
      { target: "CLAUDE.md", kind: "seed", text: "claude v2\n" },
    ]);
    f.lines.length = 0;
    expect(await projectUpgrade(opts(f, { packageVersion: "2.0.0" }))).toBe(0);
    expect(read(f, ".specsmd/a.md")).toBe("a v2\n");
    expect(read(f, ".specsmd/b.md")).toBe("mine\n");
    expect(read(f, "CLAUDE.md")).toBe("claude v1\n");
    expect(f.lines.some((l) => l.startsWith("  diff: diff -u .specsmd/b.md "))).toBe(true);
    const manifest = readInstallManifest(f.root);
    expect(manifest?.files[".specsmd/a.md"]?.hash).toBe(hashBytes(Buffer.from("a v2\n")));
    expect(manifest?.files[".specsmd/b.md"]?.hash).toBe(hashBytes(Buffer.from("b v1\n")));
  });

  test("AC-2 deletes removed template files only when unmodified; records the new version", async () => {
    const f = fixture();
    await projectInstall(opts(f));
    writeFileSync(join(f.root, ".specsmd/b.md"), "mine\n");
    putTemplates(f.templates, [{ target: "CLAUDE.md", kind: "seed", text: "claude v1\n" }]);
    await projectUpgrade(opts(f, { packageVersion: "2.0.0" }));
    expect(existsSync(join(f.root, ".specsmd/a.md"))).toBe(false);
    expect(read(f, ".specsmd/b.md")).toBe("mine\n");
    expect(f.lines.join("\n")).toContain("kept (removed from templates, modified locally): .specsmd/b.md");
    const manifest = readInstallManifest(f.root);
    expect(manifest?.version).toBe("2.0.0");
    expect(Object.keys(manifest?.files ?? {})).toEqual(["CLAUDE.md"]);
  });

  test("AC-3 dry run prints the plan without changes", async () => {
    const f = fixture();
    await projectInstall(opts(f));
    putTemplates(f.templates, [{ target: ".specsmd/a.md", kind: "managed", text: "a v2\n" }]);
    const before = read(f, INSTALL_MANIFEST_PATH);
    f.lines.length = 0;
    await projectUpgrade(opts(f, { dryRun: true, packageVersion: "2.0.0" }));
    expect(read(f, ".specsmd/a.md")).toBe("a v1\n");
    expect(existsSync(join(f.root, ".specsmd/b.md"))).toBe(true);
    expect(read(f, INSTALL_MANIFEST_PATH)).toBe(before);
    expect(f.lines).toContain("would update: .specsmd/a.md");
    expect(f.lines).toContain("would delete: .specsmd/b.md");
  });

  test("a repeated upgrade reports no changes", async () => {
    const f = fixture();
    await projectInstall(opts(f));
    f.lines.length = 0;
    await projectUpgrade(opts(f));
    expect(f.lines).toEqual(["no changes"]);
  });
});

describe("gitignore-block", () => {
  test("AC-1 install writes one block with the required entries", async () => {
    const f = fixture();
    await projectInstall(opts(f));
    const text = read(f, ".gitignore");
    expect(text.split("\n").filter((l) => l === BLOCK_BEGIN)).toHaveLength(1);
    for (const entry of [
      "CLAUDE.local.md",
      "memory-bank/*.local.yaml",
      ".claude/settings.local.json",
      ".clodus/state.db*",
      "memory-bank/intents/*/run-state.json",
    ]) {
      expect(text.split("\n")).toContain(entry);
    }
    expect(text).not.toContain("install-manifest");
    expect(IGNORE_ENTRIES).toContain("memory-bank/*.local.yaml");
  });

  test("AC-2 rewrites only the block, keeps outside entries, no duplicate", async () => {
    const f = fixture();
    writeFileSync(
      join(f.root, ".gitignore"),
      `top\n${BLOCK_BEGIN}\nstale\n${BLOCK_END}\nbottom\n`,
    );
    await projectInstall(opts(f));
    await projectUpgrade(opts(f));
    const text = read(f, ".gitignore");
    expect(text.startsWith("top\n")).toBe(true);
    expect(text.endsWith(`${BLOCK_END}\nbottom\n`)).toBe(true);
    expect(text).not.toContain("stale");
    expect(text.split("\n").filter((l) => l === BLOCK_BEGIN)).toHaveLength(1);
  });

  test("appends to an existing file without a trailing newline and is idempotent", () => {
    const once = applyGitignoreBlock("a\nb");
    expect(once.startsWith("a\nb\n\n" + BLOCK_BEGIN)).toBe(true);
    expect(applyGitignoreBlock(once)).toBe(once);
    expect(applyGitignoreBlock("")).toBe(applyGitignoreBlock(applyGitignoreBlock("")));
  });

  test("preserves CRLF line endings", () => {
    const once = applyGitignoreBlock("a\r\n");
    expect(once).toContain(`${BLOCK_BEGIN}\r\n`);
    expect(applyGitignoreBlock(once)).toBe(once);
  });

  test("an unterminated or repeated block is an error and install exits 1", async () => {
    expect(() => applyGitignoreBlock(`${BLOCK_BEGIN}\nx\n`)).toThrow(GitignoreBlockError);
    expect(() => applyGitignoreBlock(`${BLOCK_END}\n${BLOCK_BEGIN}\n`)).toThrow(GitignoreBlockError);
    const f = fixture();
    writeFileSync(join(f.root, ".gitignore"), `${BLOCK_BEGIN}\n`);
    expect(await projectInstall(opts(f))).toBe(PROJECT_EXIT.error);
  });
});

describe("install manifest safety", () => {
  test("unsafe target paths are refused", () => {
    for (const bad of ["../x", "/etc/x", "a/../../x", "a\\b", ""]) {
      expect(() => resolveTarget("/tmp/p", bad)).toThrow(InstallManifestError);
    }
  });

  test("a malformed or unsafe project manifest makes upgrade exit 1", async () => {
    const f = fixture();
    await projectInstall(opts(f));
    const good = hashBytes(Buffer.from("x"));
    writeFileSync(
      join(f.root, INSTALL_MANIFEST_PATH),
      JSON.stringify({
        schema: "clodus-install-manifest/v1",
        version: "1",
        clients: [],
        files: { "../evil": { hash: good } },
      }),
    );
    expect(await projectUpgrade(opts(f))).toBe(PROJECT_EXIT.error);
    expect(() => parseInstallManifest("{")).toThrow(InstallManifestError);
    expect(() => parseInstallManifest("{}")).toThrow(InstallManifestError);
  });
});
