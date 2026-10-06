// EN: Acceptance checks of bolt specsmd-vendoring-patch-set (stories symbolic-ids-patch, stale-paths-patch,
// EN: agent-frontmatter-patch). Run from the repository root after "npm ci":
// EN:   node --test memory-bank/bolts/specsmd-vendoring-patch-set/checks/
// RU: Приемочные проверки bolt specsmd-vendoring-patch-set (истории symbolic-ids-patch, stale-paths-patch,
// RU: agent-frontmatter-patch). Запуск из корня репозитория после "npm ci":
// RU:   node --test memory-bank/bolts/specsmd-vendoring-patch-set/checks/

import { describe, test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
  mkdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";

// EN: Repository root = git top level of this file. RU: Корень репозитория = git top level этого файла.
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: HERE, encoding: "utf8" }).trim();
const SYNC = join(ROOT, "integrations/specsmd/dist/bin/aidlc-sync.js");
const VALIDATOR = join(ROOT, ".specsmd/aidlc/scripts/artifact-validator.cjs");

// EN: The 24 files of research R1 §3 (paths relative to .specsmd/aidlc/).
// RU: 24 файла из исследования R1 §3 (пути относительно .specsmd/aidlc/).
const R1_FILES = [
  "quick-start.md",
  "scripts/artifact-validator.cjs",
  "scripts/bolt-complete.cjs",
  "skills/construction/bolt-replan.md",
  "skills/construction/bolt-start.md",
  "skills/construction/bolt-status.md",
  "skills/inception/bolt-plan.md",
  "skills/inception/intent-create.md",
  "skills/inception/review.md",
  "skills/inception/story-create.md",
  "skills/inception/units.md",
  "skills/operations/monitor.md",
  "templates/construction/bolt-template.md",
  "templates/construction/construction-log-template.md",
  "templates/construction/bolt-types/ddd-construction-bolt/ddd-01-domain-model-template.md",
  "templates/construction/bolt-types/ddd-construction-bolt/ddd-02-technical-design-template.md",
  "templates/construction/bolt-types/ddd-construction-bolt/ddd-03-test-report-template.md",
  "templates/inception/inception-log-template.md",
  "templates/inception/requirements-template.md",
  "templates/inception/stories-template.md",
  "templates/inception/story-template.md",
  "templates/inception/system-context-template.md",
  "templates/inception/unit-brief-template.md",
  "templates/inception/units-template.md",
];

// EN: Design 3.4 additions and the coordinator-approved extension (option A).
// RU: Дополнения дизайна 3.4 и расширение, одобренное координатором (вариант A).
const EXTRA_FILES = ["memory-bank.yaml", "agents/inception-agent.md"];
const EXTENSION_FILES = [
  "skills/master/analyze-context.md",
  "skills/construction/navigator.md",
  "skills/construction/bolt-list.md",
  "templates/construction/bolt-types/ddd-construction-bolt.md",
];
const SYMBOLIC_TARGETS = [...R1_FILES, ...EXTRA_FILES, ...EXTENSION_FILES]
  .map((path) => `.specsmd/aidlc/${path}`)
  .sort();

const AGENT_NAMES = ["construction-agent", "inception-agent", "master-agent", "operations-agent"];
const COMMAND_FILES = AGENT_NAMES.map((name) => `.claude/commands/specsmd-${name}.md`);
const AGENT_FILES = AGENT_NAMES.map((name) => `.claude/agents/specsmd-${name}.md`);
const STALE_TARGETS = [...COMMAND_FILES, ...AGENT_FILES, ".specsmd/aidlc/agents/operations-agent.md"].sort();

const ORDINAL_PLACEHOLDERS = /\{NNN\}|\{UUU\}|\{SSS\}|\{BBB\}|3-digit/;
// EN: Numeric example names such as 001-auth-service; ADR file numbers (adr-001-...) are not artifact ids.
// RU: Числовые примеры имен вида 001-auth-service; номера ADR (adr-001-...) не являются id артефактов.
const NUMERIC_NAME = /(?<![\w-])\d{3}-[a-z]/;
const LEGACY_BOLT_NAME = /bolt-\{unit[^}]*\}-/;

function read(path) {
  return readFileSync(join(ROOT, path), "utf8");
}

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

function git(args, cwd = ROOT) {
  return execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function sync(args, cwd = ROOT) {
  const result = spawnSync(process.execPath, [SYNC, ...args], { cwd, encoding: "utf8" });
  let json;
  try {
    json = JSON.parse(result.stdout);
  } catch {
    json = undefined;
  }
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, json };
}

function manifest() {
  return parseYaml(read("vendor/specsmd/UPSTREAM.yaml"));
}

function patchEntry(id) {
  return (manifest().patches ?? []).find((entry) => entry.id === id);
}

function frontmatter(text) {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
  return match === null ? undefined : { raw: match[1], data: parseYaml(match[1]) };
}

// EN: Splits a patch file into per-target sections. RU: Делит файл патча на секции по целевым файлам.
function patchSections(text) {
  const sections = new Map();
  // EN: Each section starts with its "diff --git" header line. RU: Каждая секция начинается со строки "diff --git".
  for (const chunk of text.split(/^(?=diff --git )/m)) {
    const match = /^(?:diff --git \S+ \S+\n)?--- a\/(\S+)\n\+\+\+ b\/(\S+)\n/.exec(chunk);
    if (match !== null) {
      sections.set(match[1], chunk.slice(match[0].length));
    }
  }
  return sections;
}

// EN: Runs the upstream validator with cwd = dir and returns its JSON summary.
// RU: Запускает upstream-валидатор с cwd = dir и возвращает его JSON-сводку.
function runValidator(dir) {
  const result = spawnSync(process.execPath, [VALIDATOR, "--json"], { cwd: dir, encoding: "utf8" });
  const start = result.stdout.indexOf("\n{");
  assert.notEqual(start, -1, `validator printed no JSON: ${result.stdout}${result.stderr}`);
  return JSON.parse(result.stdout.slice(start + 1));
}

// EN: Backtick paths of a Markdown file: tokens with "/" that do not start with "/" (slash commands).
// RU: Пути в обратных кавычках: токены с "/", не начинающиеся с "/" (slash-команды).
function backtickPaths(text) {
  const paths = new Set();
  for (const match of text.matchAll(/`([^`\s]+)`/g)) {
    const token = match[1];
    if (token.includes("/") && !token.startsWith("/") && !token.includes("://")) {
      paths.add(token);
    }
  }
  return [...paths];
}

// EN: Illustrative placeholders that are not repository paths (recorded in the stale-paths summary).
// RU: Иллюстративные шаблоны, не являющиеся путями репозитория (указаны в summary патча stale-paths).
const ILLUSTRATIVE = new Set(["{unit}/deployment/"]);

function pathExists(token) {
  if (ILLUSTRATIVE.has(token)) {
    return true;
  }
  if (!token.includes("{")) {
    return existsSync(join(ROOT, token));
  }
  // EN: "{x}" placeholder inside a file name: at least one file must match. RU: шаблон "{x}" в имени: нужен хотя бы один файл.
  const dir = token.slice(0, token.lastIndexOf("/", token.indexOf("{")) + 1);
  const pattern = new RegExp(
    `^${token.slice(dir.length).replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\\?\{[^}]+\\?\}/g, "[^/]+")}$`,
  );
  return existsSync(join(ROOT, dir)) && readdirSync(join(ROOT, dir)).some((name) => pattern.test(name));
}

// EN: Copy of the vendoring state in a fresh git repository (no network, hermetic).
// RU: Копия состояния вендоринга в новом git-репозитории (без сети, герметично).
function scratchRepository() {
  const dir = mkdtempSync(join(tmpdir(), "patch-set-"));
  for (const path of ["vendor", ".specsmd", ".claude", ".gitattributes"]) {
    cpSync(join(ROOT, path), join(dir, path), { recursive: true });
  }
  symlinkSync(join(ROOT, "node_modules"), join(dir, "node_modules"));
  writeFileSync(join(dir, ".gitignore"), "node_modules\n.aidlc-sync/\n");
  git(["init", "-q"], dir);
  git(["add", "-A"], dir);
  git(["-c", "user.name=check", "-c", "user.email=check@localhost", "commit", "-q", "-m", "fixture"], dir);
  return dir;
}

describe("symbolic-ids-patch", () => {
  test("AC1: the existing memory-bank.yaml edit is captured first, before any other change", () => {
    const log = git(["log", "--reverse", "--format=%H", "--", "vendor/specsmd/patches/symbolic-ids.patch"])
      .trim()
      .split("\n")
      .filter(Boolean);
    assert.ok(log.length > 0, "symbolic-ids.patch has no history");
    const first = log[0];
    const firstManifest = parseYaml(git(["show", `${first}:vendor/specsmd/UPSTREAM.yaml`]));
    const entry = firstManifest.patches.find((item) => item.id === "symbolic-ids");
    assert.deepEqual(entry.targets, [".specsmd/aidlc/memory-bank.yaml"]);
    // EN: The captured result equals the local file as it was before the bolt. RU: Результат = локальный файл до bolt.
    const original = git(["show", `${first}^:.specsmd/aidlc/memory-bank.yaml`]);
    assert.equal(entry.result_sha256[".specsmd/aidlc/memory-bank.yaml"], sha256(original));
    assert.match(original, /format: "\{intent-slug\}"/);
    // EN: Nothing else in .specsmd/ or .claude/ changed in that commit. RU: В этом коммите ничего больше не менялось.
    const changed = git(["diff", "--name-only", `${first}^`, first]).trim().split("\n");
    assert.deepEqual(
      changed.filter((path) => path.startsWith(".specsmd/") || path.startsWith(".claude/")),
      [],
    );
  });

  test("AC2: no ordinal placeholder or 3-digit rule remains in the 24 files of R1 §3", () => {
    for (const path of R1_FILES) {
      const lines = read(`.specsmd/aidlc/${path}`).split("\n");
      const hits = lines.filter((line) => ORDINAL_PLACEHOLDERS.test(line));
      assert.deepEqual(hits, [], `.specsmd/aidlc/${path}`);
    }
  });

  test("AC2 (extended): no ordinal placeholder in the whole materialized tree", () => {
    const files = git(["ls-files", "-co", "--exclude-standard", ".specsmd", ".claude/commands", ".claude/agents"])
      .trim()
      .split("\n")
      .filter((path) => path.startsWith(".specsmd/") || /\/specsmd-[^/]+\.md$/.test(path));
    for (const path of files) {
      assert.doesNotMatch(read(path), ORDINAL_PLACEHOLDERS, path);
    }
  });

  test("edge: numeric example names are rewritten to symbolic examples in prompt and template targets", () => {
    for (const path of SYMBOLIC_TARGETS.filter((item) => item.endsWith(".md") || item.endsWith(".yaml"))) {
      const lines = read(path).split("\n");
      const hits = lines.filter((line) => NUMERIC_NAME.test(line) || LEGACY_BOLT_NAME.test(line));
      assert.deepEqual(hits, [], path);
    }
  });

  test("edge: inception-agent bolt path and bolt-template id use the symbolic bolt id", () => {
    assert.match(read(".specsmd/aidlc/agents/inception-agent.md"), /`memory-bank\/bolts\/\{unit-slug\}-\{bolt-slug\}\/bolt\.md`/);
    const template = read(".specsmd/aidlc/templates/construction/bolt-template.md");
    assert.match(template, /^id: \{unit-slug\}-\{bolt-slug\}$/m);
    assert.match(template, /^unit: \{unit-slug\}$/m);
    assert.match(template, /^intent: \{intent-slug\}$/m);
  });

  test("AC3: bolt-plan.md §7.2 instructs symbolic bolt ids and the collision check", () => {
    const text = read(".specsmd/aidlc/skills/inception/bolt-plan.md");
    const start = text.indexOf("2. **Determine Bolt ID**");
    const end = text.indexOf("3. **Create Directory + File Per Bolt**");
    assert.ok(start !== -1 && end > start, "section 7.2 not found");
    const section = text.slice(start, end);
    assert.match(section, /\{unit-slug\}-\{bolt-slug\}/);
    assert.match(section, /symbolic/i);
    assert.match(section, /`memory-bank\/`/);
    assert.match(section, /`git branch -a`/);
    assert.match(section, /`git ls-tree[^`]*dev[^`]*`/);
    assert.match(section, /dependenc/i);
    assert.doesNotMatch(section, /GLOBAL|highest|next available number|sequence/i);
  });

  test("AC4: validator regexes accept kebab-case symbolic names", () => {
    const text = read(".specsmd/aidlc/scripts/artifact-validator.cjs");
    for (const kind of ["intent", "unit", "story", "bolt"]) {
      assert.match(text, new RegExp(`^\\s+${kind}: /\\^\\[a-z0-9\\]\\+\\(\\?:-\\[a-z0-9\\]\\+\\)\\*\\$/,`, "m"), kind);
    }
  });

  test("AC4: validator on this repository reports no naming error for intent, unit, story or bolt names", () => {
    const report = runValidator(ROOT);
    const naming = report.results.filter(
      (item) => item.type === "naming" && !relative("memory-bank", item.file).split("/").at(-1).startsWith("."),
    );
    assert.deepEqual(naming, []);
  });

  describe("AC4: validator on a fixture with symbolic, legacy and invalid names", () => {
    let dir;
    before(() => {
      dir = mkdtempSync(join(tmpdir(), "patch-set-validator-"));
      const stories = (intent, unit) => join(dir, "memory-bank/intents", intent, "units", unit, "stories");
      mkdirSync(stories("rag-indexing", "indexer-core"), { recursive: true });
      mkdirSync(stories("001-user-authentication", "001-auth-service"), { recursive: true });
      mkdirSync(stories("Bad_Intent", "Bad Unit"), { recursive: true });
      writeFileSync(join(stories("rag-indexing", "indexer-core"), "chunk-markdown-files.md"), "# s\n");
      writeFileSync(join(stories("001-user-authentication", "001-auth-service"), "001-user-signup.md"), "# s\n");
      writeFileSync(join(stories("Bad_Intent", "Bad Unit"), "Bad_Story.md"), "# s\n");
      for (const bolt of ["indexer-core-chunking", "001-auth-service", "Bad_Bolt"]) {
        mkdirSync(join(dir, "memory-bank/bolts", bolt), { recursive: true });
      }
    });
    after(() => rmSync(dir, { recursive: true, force: true }));

    test("symbolic and legacy 001-x names pass, invalid names still fail", () => {
      const report = runValidator(dir);
      const flagged = report.results
        .filter((item) => item.type === "naming")
        .map((item) => item.file.split("/").at(-1))
        .sort();
      assert.deepEqual(flagged, ["Bad Unit", "Bad_Bolt", "Bad_Intent", "Bad_Story.md"]);
      for (const item of report.results.filter((entry) => entry.type === "naming")) {
        assert.doesNotMatch(item.message, ORDINAL_PLACEHOLDERS);
      }
    });
  });

  test("edge: bolt-complete.cjs changes are comment lines only", () => {
    const sections = patchSections(read("vendor/specsmd/patches/symbolic-ids.patch"));
    const body = sections.get(".specsmd/aidlc/scripts/bolt-complete.cjs");
    assert.ok(body !== undefined, "bolt-complete.cjs is not a target of symbolic-ids");
    const changed = body.split("\n").filter((line) => /^[+-]/.test(line));
    assert.ok(changed.length > 0);
    for (const line of changed) {
      assert.match(line.slice(1), /^\s*(\*|\/\*|\/\/)/, line);
    }
  });

  test("AC5: manifest entry has summary, rationale CLAUDE.md section 4 and all targets", () => {
    const entry = patchEntry("symbolic-ids");
    assert.ok(entry !== undefined, "patch symbolic-ids is not recorded");
    assert.equal(entry.file, "vendor/specsmd/patches/symbolic-ids.patch");
    assert.equal(entry.rationale, "CLAUDE.md section 4");
    assert.ok(entry.summary.length > 0);
    for (const path of EXTENSION_FILES) {
      assert.ok(entry.summary.includes(path.split("/").at(-1)), `summary does not name ${path}`);
    }
    assert.deepEqual([...entry.targets].sort(), SYMBOLIC_TARGETS);
    assert.deepEqual(Object.keys(entry.base_sha256).sort(), SYMBOLIC_TARGETS);
    assert.deepEqual(Object.keys(entry.result_sha256).sort(), SYMBOLIC_TARGETS);
  });
});

describe("stale-paths-patch", () => {
  test("AC1: every backtick path in command and agent copies exists in the repository", () => {
    for (const path of [...COMMAND_FILES, ...AGENT_FILES]) {
      const missing = backtickPaths(read(path)).filter((token) => !pathExists(token));
      assert.deepEqual(missing, [], path);
    }
  });

  test("AC1: stale prefixes are gone from command and agent copies", () => {
    for (const path of [...COMMAND_FILES, ...AGENT_FILES]) {
      const text = read(path);
      assert.doesNotMatch(text, /src\/flows\/aidlc\//, path);
      assert.doesNotMatch(text, /\.specsmd\/skills\//, path);
      assert.doesNotMatch(text, /\.specsmd\/bolt-types\//, path);
    }
  });

  test("AC2: construction command plans bolts with the inception bolt-plan skill", () => {
    for (const path of [COMMAND_FILES[0], AGENT_FILES[0]]) {
      const line = read(path)
        .split("\n")
        .find((item) => item.includes("**Plan Bolts**"));
      assert.ok(line !== undefined, path);
      assert.match(line, /`\.specsmd\/aidlc\/skills\/inception\/bolt-plan\.md`/, path);
    }
  });

  test("AC3: operations-agent.md references neither menu.md nor rollback.md, and its paths exist", () => {
    const text = read(".specsmd/aidlc/agents/operations-agent.md");
    assert.doesNotMatch(text, /menu\.md|rollback\.md/);
    const missing = backtickPaths(text).filter((token) => !pathExists(token));
    assert.deepEqual(missing, []);
  });

  test("edge: the command and agent copies receive identical hunks", () => {
    const sections = patchSections(read("vendor/specsmd/patches/stale-paths.patch"));
    for (const name of AGENT_NAMES) {
      const command = sections.get(`.claude/commands/specsmd-${name}.md`);
      const agent = sections.get(`.claude/agents/specsmd-${name}.md`);
      assert.ok(command !== undefined && agent !== undefined, name);
      assert.equal(agent, command, name);
    }
  });

  test("AC4: stale-paths is recorded after symbolic-ids with summary, rationale and targets", () => {
    const ids = (manifest().patches ?? []).map((entry) => entry.id);
    assert.ok(ids.indexOf("symbolic-ids") !== -1 && ids.indexOf("stale-paths") > ids.indexOf("symbolic-ids"));
    const entry = patchEntry("stale-paths");
    assert.equal(entry.file, "vendor/specsmd/patches/stale-paths.patch");
    assert.ok(entry.summary.includes("{unit}/deployment/"), "summary must name the illustrative path left unchanged");
    assert.ok(entry.rationale.length > 0);
    assert.deepEqual([...entry.targets].sort(), STALE_TARGETS);
  });
});

describe("agent-frontmatter-patch", () => {
  test("AC1: each agent copy has name = file name and the original description", () => {
    for (const name of AGENT_NAMES) {
      const agent = frontmatter(read(`.claude/agents/specsmd-${name}.md`));
      const upstream = frontmatter(read(`vendor/specsmd/aidlc/commands/${name}.md`));
      assert.ok(agent !== undefined && upstream !== undefined, name);
      assert.equal(agent.data.name, `specsmd-${name}`);
      assert.equal(agent.data.description, upstream.data.description);
      // EN: name is placed above description. RU: name стоит над description.
      assert.match(agent.raw, /^name: specsmd-[a-z-]+\ndescription: /);
    }
  });

  test("AC2: command and agent copies differ only by the frontmatter name line", () => {
    for (const name of AGENT_NAMES) {
      const command = read(`.claude/commands/specsmd-${name}.md`);
      const agent = read(`.claude/agents/specsmd-${name}.md`);
      assert.equal(agent.replace(`---\nname: specsmd-${name}\n`, "---\n"), command, name);
      assert.notEqual(agent, command, name);
    }
  });

  test("AC3: doctor reports no .claude/agents file with a missing name, and passes", () => {
    const result = sync(["doctor", "--json"]);
    assert.ok(result.json !== undefined, result.stdout + result.stderr);
    const missing = result.json.problems.filter((item) => item.kind === "frontmatter");
    assert.deepEqual(missing, []);
    assert.equal(result.status, 0, JSON.stringify(result.json.problems));
  });

  test("patch order is symbolic-ids, stale-paths, agent-frontmatter", () => {
    const entries = manifest().patches ?? [];
    assert.deepEqual(
      entries.map((entry) => entry.id),
      ["symbolic-ids", "stale-paths", "agent-frontmatter"],
    );
    const entry = patchEntry("agent-frontmatter");
    assert.deepEqual([...entry.targets].sort(), [...AGENT_FILES].sort());
    assert.ok(entry.summary.length > 0 && entry.rationale.length > 0);
  });
});

describe("patch set on the repository", () => {
  test("verify exits 0: pristine intact, every patch applies, no drift", () => {
    const result = sync(["verify", "--json"]);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.deepEqual(result.json.drift, []);
  });

  test("materialize without --force reports nothing to change", () => {
    const dir = scratchRepository();
    try {
      const before = git(["status", "--porcelain"], dir);
      const result = sync(["materialize", "--json"], dir);
      assert.equal(result.status, 0, result.stdout + result.stderr);
      assert.equal(git(["status", "--porcelain"], dir), before);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("edge: a new agent copy without name is flagged by doctor", () => {
    const dir = scratchRepository();
    try {
      writeFileSync(join(dir, ".claude/agents/specsmd-extra-agent.md"), "---\ndescription: extra\n---\n\n# Extra\n");
      const result = sync(["doctor", "--json"], dir);
      assert.notEqual(result.status, 0);
      assert.ok(
        result.json.problems.some(
          (item) => item.kind === "frontmatter" && item.path === ".claude/agents/specsmd-extra-agent.md",
        ),
        JSON.stringify(result.json.problems),
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("edge: upstream adding the same name line makes agent-frontmatter empty and it is dropped", () => {
    const dir = scratchRepository();
    try {
      const upstream = join(dir, "upstream");
      cpSync(join(ROOT, "vendor/specsmd/aidlc"), join(upstream, "src/flows/aidlc"), { recursive: true });
      for (const name of AGENT_NAMES) {
        const path = join(upstream, "src/flows/aidlc/commands", `${name}.md`);
        writeFileSync(path, readFileSync(path, "utf8").replace(/^---\n/, `---\nname: specsmd-${name}\n`));
      }
      git(["init", "-q"], upstream);
      git(["add", "-A"], upstream);
      const tree = git(["rev-parse", `${git(["write-tree"], upstream).trim()}:src/flows/aidlc`], upstream).trim();
      rmSync(join(upstream, ".git"), { recursive: true, force: true });
      const upgrade = ["upgrade", "--ref", "v0.1.75", "--source", "dir", "--from", upstream, "--expect-tree", tree];
      // EN: The dry run plans the patch as empty. RU: Пробный прогон помечает патч как пустой.
      const plan = sync([...upgrade, "--dry-run", "--json"], dir);
      assert.equal(plan.status, 0, plan.stdout + plan.stderr);
      assert.deepEqual(
        plan.json.patches.map((item) => [item.id, item.status]),
        [
          ["symbolic-ids", "clean"],
          ["stale-paths", "clean"],
          ["agent-frontmatter", "empty"],
        ],
      );
      // EN: The real upgrade drops it and keeps the other patches. RU: Реальное обновление удаляет его, остальные остаются.
      const result = sync([...upgrade, "--json"], dir);
      assert.equal(result.status, 0, result.stdout + result.stderr);
      assert.deepEqual(result.json.dropped_patches, ["agent-frontmatter"]);
      assert.deepEqual(result.json.conflicted, []);
      const upgraded = parseYaml(readFileSync(join(dir, "vendor/specsmd/UPSTREAM.yaml"), "utf8"));
      assert.deepEqual(
        upgraded.patches.map((entry) => entry.id),
        ["symbolic-ids", "stale-paths"],
      );
      assert.equal(sync(["verify"], dir).status, 0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
