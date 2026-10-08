// EN: Acceptance checks of bolt verification-docs-methodology (stories aidlc-methodology-guide,
// EN: vendoring-upgrade-guide). Run from the repository root after "npm ci":
// EN:   node --test memory-bank/bolts/verification-docs-methodology/checks/
// RU: Приемочные проверки bolt verification-docs-methodology (истории aidlc-methodology-guide,
// RU: vendoring-upgrade-guide). Запуск из корня репозитория после "npm ci":
// RU:   node --test memory-bank/bolts/verification-docs-methodology/checks/

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";

// EN: Repository root = git top level of this file. RU: Корень репозитория = git top level этого файла.
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: HERE, encoding: "utf8" }).trim();
const SYNC = join(ROOT, "integrations/specsmd/dist/bin/aidlc-sync.js");
const GUIDES = ["methodology", "vendoring"];
const LANGS = ["en", "ru"];

// EN: Pages of this intent that other bolts create (design section 1); links to them are allowed before they exist.
// RU: Страницы интента, создаваемые другими bolt (дизайн, раздел 1); ссылки на них допустимы до их появления.
const INTENT_PAGES = new Set(
  LANGS.flatMap((lang) =>
    ["aidlc/methodology", "aidlc/vendoring", "verification/loop", "verification/roles", "verification/configuration"].map(
      (page) => `docs/${lang}/${page}.md`,
    ),
  ).concat(["README.md", "README.ru.md"]),
);

// EN: Paths that are documented but do not exist in the work tree by definition (approved by the coordinator):
// EN: the lock exists only while a command runs; the two old upstream paths are what the stale-paths patch replaces.
// RU: Пути, которые документируются, но по определению отсутствуют в рабочем дереве (согласовано с координатором):
// RU: блокировка существует только во время работы команды; два старых пути upstream заменяет патч stale-paths.
const ABSENT_BY_DESIGN = new Set(["vendor/specsmd/.lock", ".specsmd/skills/", ".specsmd/bolt-types/"]);

function docPath(lang, guide) {
  return `docs/${lang}/aidlc/${guide}.md`;
}

function readDoc(lang, guide) {
  return readFileSync(join(ROOT, docPath(lang, guide)), "utf8");
}

/**
 * EN: Minimal Markdown model: headings, fenced code blocks, tables, inline code spans, links and prose per section.
 * RU: Минимальная модель Markdown: заголовки, блоки кода, таблицы, inline-код, ссылки и текст по разделам.
 */
function parseMarkdown(text) {
  const lines = text.split("\n");
  const headings = [];
  const blocks = [];
  const tables = [];
  const sections = [{ spans: [], links: [] }];
  const prose = [];
  let fence = null;
  let table = null;
  for (const line of lines) {
    if (fence !== null) {
      if (/^```\s*$/.test(line)) {
        blocks.push(fence);
        fence = null;
      } else {
        fence.lines.push(line);
      }
      continue;
    }
    const open = /^```(\S*)\s*$/.exec(line);
    if (open !== null) {
      fence = { lang: open[1], lines: [] };
      table = null;
      continue;
    }
    if (/^\s*\|/.test(line)) {
      if (table === null) {
        table = { rows: [] };
        tables.push(table);
      }
      const cells = line.trim().replace(/^\|/, "").replace(/\|$/, "").split(/(?<!\\)\|/);
      if (!cells.every((cell) => /^\s*:?-{3,}:?\s*$/.test(cell))) {
        table.rows.push(cells.length);
      }
    } else {
      table = null;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading !== null) {
      headings.push(heading[1].length);
      sections.push({ spans: [], links: [] });
    }
    const section = sections[sections.length - 1];
    for (const match of line.matchAll(/`([^`]+)`/g)) {
      section.spans.push(match[1]);
    }
    for (const match of line.replace(/`[^`]+`/g, "").matchAll(/\]\(([^)\s]+)\)/g)) {
      section.links.push(match[1]);
    }
    prose.push(line.replace(/`[^`]+`/g, " ").replace(/\]\([^)]*\)/g, "]"));
  }
  assert.equal(fence, null, "unterminated code fence");
  return { headings, blocks, tables, sections, prose: prose.join("\n") };
}

// EN: Agent, model and vendor wording forbidden by CLAUDE.md section 1. RU: Формулировки, запрещенные CLAUDE.md, раздел 1.
const FORBIDDEN = [
  /(?<![\p{L}\p{N}])(?:sub)?agents?(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])LLMs?(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])AI(?![\p{L}\p{N}]|-DLC)/gu,
  /(?<![\p{L}\p{N}])claude(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])assistants?(?![\p{L}\p{N}])/giu,
  /(?<![\p{L}\p{N}])(?:ChatGPT|GPT|Opus|Sonnet|Haiku|Anthropic|OpenAI|Copilot)(?![\p{L}\p{N}])/giu,
  /language models?/giu,
  /generated (?:by|with)/giu,
  /(?<![\p{L}\p{N}])(?:prompts?|persona)(?![\p{L}\p{N}])/giu,
  /агент/giu,
  /(?<![\p{L}\p{N}])ИИ(?![\p{L}\p{N}])/gu,
  /нейросет/giu,
  /ассистент/giu,
  /языков\p{L}* модел/giu,
  /промпт/giu,
  /сгенерирован/giu,
];

/**
 * EN: Forbidden words in prose; in code only standalone words count (an identifier part next to - / . _ is allowed).
 * RU: Запрещенные слова в тексте; в коде учитываются только отдельные слова (часть идентификатора рядом с - / . _ допустима).
 */
function forbiddenHits(text) {
  const model = parseMarkdown(text);
  const hits = [];
  for (const pattern of FORBIDDEN) {
    for (const match of model.prose.matchAll(pattern)) {
      hits.push(`prose: "${match[0]}"`);
    }
  }
  const code = [
    ...model.blocks.flatMap((block) => block.lines),
    ...model.sections.flatMap((section) => section.spans),
  ];
  for (const line of code) {
    for (const pattern of FORBIDDEN) {
      for (const match of line.matchAll(pattern)) {
        const before = line[match.index - 1] ?? " ";
        const after = line[match.index + match[0].length] ?? " ";
        if (!/[-/._]/.test(before) && !/[-/._]/.test(after)) {
          hits.push(`code: "${match[0]}" in ${line.trim()}`);
        }
      }
    }
  }
  return hits;
}

function sortedCopy(items) {
  return [...items].sort();
}

/**
 * EN: Concrete repository paths named in code (no placeholders, globs or templates).
 * RU: Конкретные пути репозитория, названные в коде (без подстановок, glob и шаблонов).
 */
function concretePaths(text) {
  const model = parseMarkdown(text);
  const prefixes = [".specsmd/", ".claude/", "vendor/", "integrations/", "memory-bank/standards/", "docs/"];
  const tokens = model.sections
    .flatMap((section) => section.spans)
    .flatMap((span) => span.split(/\s+/))
    .map((token) => token.replace(/[,;:)]+$/, ""));
  return [
    ...new Set(
      tokens.filter(
        (token) =>
          prefixes.some((prefix) => token.startsWith(prefix)) && !/[{}<>*?[\]]|\.\.\./.test(token) && !token.endsWith("-"),
      ),
    ),
  ];
}

function allText(guide) {
  return LANGS.map((lang) => readDoc(lang, guide)).join("\n");
}

function codeOf(text) {
  const model = parseMarkdown(text);
  return [
    ...model.blocks.flatMap((block) => block.lines),
    ...model.sections.flatMap((section) => section.spans),
  ].join("\n");
}

function runSync(args) {
  const result = spawnSync(process.execPath, [SYNC, ...args], { cwd: ROOT, encoding: "utf8" });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

/**
 * EN: Commands and flags of the built `aidlc-sync`, read from `--help`.
 * RU: Команды и флаги собранного `aidlc-sync`, прочитанные из `--help`.
 */
function cliSurface() {
  const commandsOf = (help) => {
    const section = /Commands:\n([\s\S]*?)\n\n/.exec(help);
    return section === null ? [] : [...section[1].matchAll(/^ {2}(\S+)/gm)].map((match) => match[1]);
  };
  const flagsOf = (help) => [...help.matchAll(/^\s+(?:-\w, )?(--[\w-]+)/gm)].map((match) => match[1]);
  const top = runSync(["--help"]);
  assert.equal(top.status, 0, top.stderr);
  const surface = new Map();
  for (const command of commandsOf(top.stdout)) {
    const help = runSync([command, "--help"]).stdout;
    const subcommands = commandsOf(help);
    if (subcommands.length === 0) {
      surface.set(command, flagsOf(help));
    }
    for (const sub of subcommands) {
      surface.set(`${command} ${sub}`, flagsOf(runSync([command, sub, "--help"]).stdout));
    }
  }
  return surface;
}

describe("documents exist", () => {
  for (const lang of LANGS) {
    for (const guide of GUIDES) {
      test(`${docPath(lang, guide)} exists`, () => {
        assert.ok(existsSync(join(ROOT, docPath(lang, guide))), `${docPath(lang, guide)} is missing`);
      });
    }
  }
});

describe("en/ru parity: identical structure and content", () => {
  for (const guide of GUIDES) {
    test(`${guide}: same heading levels in the same order`, () => {
      const en = parseMarkdown(readDoc("en", guide));
      const ru = parseMarkdown(readDoc("ru", guide));
      assert.deepEqual(ru.headings, en.headings);
    });
    test(`${guide}: code blocks byte-identical (diagrams: same shape)`, () => {
      const en = parseMarkdown(readDoc("en", guide)).blocks;
      const ru = parseMarkdown(readDoc("ru", guide)).blocks;
      assert.equal(ru.length, en.length, "number of code blocks");
      en.forEach((block, index) => {
        const other = ru[index];
        assert.equal(other.lang, block.lang, `block ${index} language`);
        if (block.lang === "mermaid") {
          assert.equal(other.lines.length, block.lines.length, `diagram ${index} line count`);
          const arrows = (lines) => lines.join("\n").match(/-->|---|==>/g)?.length ?? 0;
          assert.equal(arrows(other.lines), arrows(block.lines), `diagram ${index} edges`);
        } else {
          assert.deepEqual(other.lines, block.lines, `code block ${index} differs`);
        }
      });
    });
    test(`${guide}: same tables (count, rows, columns)`, () => {
      const en = parseMarkdown(readDoc("en", guide)).tables.map((table) => table.rows);
      const ru = parseMarkdown(readDoc("ru", guide)).tables.map((table) => table.rows);
      assert.deepEqual(ru, en);
    });
    test(`${guide}: same inline code and links per section`, () => {
      const en = parseMarkdown(readDoc("en", guide)).sections;
      const ru = parseMarkdown(readDoc("ru", guide)).sections;
      assert.equal(ru.length, en.length);
      en.forEach((section, index) => {
        assert.deepEqual(sortedCopy(ru[index].spans), sortedCopy(section.spans), `inline code of section ${index}`);
        const localize = (link) => link.replace("/ru/", "/en/").replace(".ru.md", ".md");
        assert.deepEqual(
          sortedCopy(ru[index].links.map(localize)),
          sortedCopy(section.links.map(localize)),
          `links of section ${index}`,
        );
      });
    });
  }
});

describe("links", () => {
  for (const lang of LANGS) {
    for (const guide of GUIDES) {
      test(`${docPath(lang, guide)}: relative links resolve and stay in the same language`, () => {
        const model = parseMarkdown(readDoc(lang, guide));
        const base = posix.dirname(docPath(lang, guide));
        for (const link of model.sections.flatMap((section) => section.links)) {
          if (/^[a-z]+:/.test(link) || link.startsWith("#")) {
            continue;
          }
          const target = posix.normalize(posix.join(base, link.split("#")[0]));
          assert.ok(existsSync(join(ROOT, target)) || INTENT_PAGES.has(target), `${link} -> ${target} does not exist`);
          if (target.startsWith("docs/")) {
            const isSwitch = target === docPath(lang === "en" ? "ru" : "en", guide);
            assert.ok(isSwitch || target.startsWith(`docs/${lang}/`), `${link} leaves docs/${lang}/`);
          }
        }
      });
      test(`${docPath(lang, guide)}: links to its translation`, () => {
        const other = lang === "en" ? "ru" : "en";
        assert.ok(readDoc(lang, guide).includes(`](../../${other}/aidlc/${guide}.md)`), "language switch link missing");
      });
    }
  }
});

describe("CLAUDE.md section 1: no agent, model or assistant wording", () => {
  for (const lang of LANGS) {
    for (const guide of GUIDES) {
      test(`${docPath(lang, guide)}`, () => {
        assert.deepEqual(forbiddenHits(readDoc(lang, guide)), []);
      });
    }
  }
  test("the detector finds forbidden words in prose and standalone code", () => {
    assert.equal(forbiddenHits("The agent runs.\n").length, 1);
    assert.equal(forbiddenHits("Агент запускается.\n").length, 1);
    assert.equal(forbiddenHits("Uses an LLM and AI tools.\n").length, 2);
    assert.equal(forbiddenHits("Run `claude --resume`.\n").length, 1);
    assert.deepEqual(forbiddenHits("AI-DLC uses `.claude/agents/specsmd-x-agent.md` and `CLAUDE.md`.\n"), []);
  });
});

describe("facts match the repository", () => {
  for (const lang of LANGS) {
    for (const guide of GUIDES) {
      test(`${docPath(lang, guide)}: every concrete path in code exists`, () => {
        const missing = concretePaths(readDoc(lang, guide)).filter(
          (path) => !existsSync(join(ROOT, path)) && !INTENT_PAGES.has(path) && !ABSENT_BY_DESIGN.has(path),
        );
        assert.deepEqual(missing, []);
      });
    }
  }
});

describe("story aidlc-methodology-guide", () => {
  const code = () => codeOf(readDoc("en", "methodology"));

  test("phases and their entry points, phase definitions and skills", () => {
    const text = code();
    for (const phase of ["master", "inception", "construction", "operations"]) {
      assert.ok(text.includes(`.claude/commands/specsmd-${phase}-agent.md`), `${phase} command file`);
      assert.ok(text.includes(`.specsmd/aidlc/agents/${phase}-agent.md`), `${phase} phase definition`);
      for (const skill of readdirSync(join(ROOT, ".specsmd/aidlc/skills", phase))) {
        assert.ok(text.includes(skill.replace(/\.md$/, "")), `skill ${phase}/${skill}`);
      }
    }
  });

  test("memory-bank layout follows memory-bank.yaml", () => {
    const text = code();
    const schema = parseYaml(readFileSync(join(ROOT, ".specsmd/aidlc/memory-bank.yaml"), "utf8"));
    assert.ok(text.includes(".specsmd/aidlc/memory-bank.yaml"));
    assert.ok(text.includes(".specsmd/aidlc/context-config.yaml"));
    for (const entry of schema.structure) {
      assert.ok(text.includes(entry.path), `structure ${entry.path}`);
    }
    for (const file of [
      "project.yaml",
      "story-index.md",
      "requirements.md",
      "system-context.md",
      "units.md",
      "inception-log.md",
      "unit-brief.md",
      "construction-log.md",
      "bolt.md",
      "decision-index.md",
    ]) {
      assert.ok(text.includes(file), file);
    }
    for (const owner of Object.keys(schema.schema.ownership)) {
      assert.ok(text.includes(owner), `ownership ${owner}`);
    }
    assert.ok(text.includes(schema.conventions.timestamps.pattern), "timestamp pattern");
  });

  test("intent -> unit -> story -> bolt with their frontmatter fields", () => {
    const text = code();
    for (const field of [
      "default_bolt_type",
      "unit_type",
      "implemented",
      "requires_bolts",
      "enables_bolts",
      "requires_units",
      "stages_completed",
      "current_stage",
      "complexity",
    ]) {
      assert.ok(text.includes(field), field);
    }
  });

  test("every bolt type with every stage name of its definition file", () => {
    const text = code();
    const dir = join(ROOT, ".specsmd/aidlc/templates/construction/bolt-types");
    for (const file of readdirSync(dir).filter((name) => name.endsWith(".md"))) {
      const type = file.replace(/\.md$/, "");
      assert.ok(text.includes(type), `bolt type ${type}`);
      const stages = [...readFileSync(join(dir, file), "utf8").matchAll(/^### Stage \d+: (.+)$/gm)].map((m) => m[1].trim());
      assert.ok(stages.length > 0, `${type} has stages`);
      for (const stage of stages) {
        assert.ok(text.includes(stage), `${type} stage ${stage}`);
      }
    }
  });

  test("checkpoints of inception, construction and operations", () => {
    const text = code();
    for (const checkpoint of ["CP1", "CP2", "CP3", "CP4"]) {
      assert.ok(text.includes(checkpoint), checkpoint);
    }
    assert.ok(text.includes("1 - Approve and continue"), "construction checkpoint options");
  });

  test("scripts with their options", () => {
    const text = code();
    for (const token of [
      "node .specsmd/aidlc/scripts/bolt-complete.cjs",
      "node .specsmd/aidlc/scripts/artifact-validator.cjs",
      "node .specsmd/aidlc/scripts/status-integrity.cjs",
      "--last-stage",
      "--json",
      "--fix",
      "memory-bank/maintenance-log.md",
      "npm ci",
    ]) {
      assert.ok(text.includes(token), token);
    }
  });

  test("symbolic ids of CLAUDE.md section 4 and the validator rule", () => {
    const text = code();
    const validator = readFileSync(join(ROOT, ".specsmd/aidlc/scripts/artifact-validator.cjs"), "utf8");
    const regex = /intent: \/(.+?)\/,/.exec(validator)[1];
    assert.ok(text.includes(regex), `validator regex ${regex}`);
    for (const token of ["{intent-slug}", "{unit-slug}", "{story-slug}.md", "{unit-slug}-{bolt-slug}", "git branch -a", "git ls-tree"]) {
      assert.ok(text.includes(token), token);
    }
  });

  test("Gitflow and work branch naming of CLAUDE.md section 3", () => {
    const text = code();
    for (const token of [
      "main",
      "dev",
      "<type>/<name>",
      "<type>/<name>--<stage>[--<bolt-id>][--<intent-id>]",
      "feature | fix | hotfix | release",
      "inception | construction | operations",
      "git worktree add",
    ]) {
      assert.ok(text.includes(token), token);
    }
  });
});

describe("story vendoring-upgrade-guide", () => {
  const code = () => codeOf(readDoc("en", "vendoring"));
  const manifest = () => parseYaml(readFileSync(join(ROOT, "vendor/specsmd/UPSTREAM.yaml"), "utf8"));

  test("layout", () => {
    const text = code();
    for (const path of [
      "vendor/specsmd/aidlc",
      "vendor/specsmd/UPSTREAM.yaml",
      "vendor/specsmd/patches",
      "vendor/specsmd/.lock",
      ".aidlc-sync",
      ".specsmd/manifest.yaml",
      "integrations/specsmd/bin/aidlc-sync",
    ]) {
      assert.ok(text.includes(path), path);
    }
  });

  test("every manifest field", () => {
    const text = code();
    const doc = manifest();
    const keys = [
      ...Object.keys(doc),
      ...Object.keys(doc.upstream).map((key) => `upstream.${key}`),
      ...Object.keys(doc.upstream.npm).map((key) => `upstream.npm.${key}`),
      ...Object.keys(doc.pristine).map((key) => `pristine.${key}`),
      ...Object.keys(doc.patches[0]).map((key) => `patches[].${key}`),
      ...Object.keys(doc.installed_manifest).map((key) => `installed_manifest.${key}`),
      ...Object.keys(doc.requirements).map((key) => `requirements.${key}`),
    ];
    for (const key of keys) {
      assert.ok(text.includes(key), `manifest field ${key}`);
    }
  });

  test("mapping rules as recorded in the manifest", () => {
    const text = code();
    for (const rule of manifest().mapping) {
      assert.ok(text.includes(rule.from), `mapping from ${rule.from}`);
      for (const target of rule.to) {
        assert.ok(text.includes(target), `mapping to ${target}`);
      }
    }
  });

  test("each patch with file, targets and rationale", () => {
    const en = readDoc("en", "vendoring");
    for (const patch of manifest().patches) {
      assert.match(en, new RegExp(`^#{2,4} .*\`${patch.id}\``, "m"), `heading for patch ${patch.id}`);
      assert.ok(codeOf(en).includes(patch.file), `patch file ${patch.file}`);
    }
  });

  test("all aidlc-sync commands and flags are documented", () => {
    const text = code();
    for (const [command, flags] of cliSurface()) {
      assert.ok(text.includes(`aidlc-sync ${command}`), `command ${command}`);
      for (const flag of flags) {
        assert.ok(text.includes(flag), `flag ${flag} of ${command}`);
      }
    }
  });

  test("documented aidlc-sync invocations use only flags known to the CLI", () => {
    const surface = cliSurface();
    const lines = codeOf(readDoc("en", "vendoring"))
      .split("\n")
      .flatMap((line) => line.split(/&&|\|\|/))
      .map((line) => line.trim().replace(/^\$\s+/, ""))
      .filter((line) => /^aidlc-sync\s/.test(line));
    assert.ok(lines.length > 0);
    for (const line of lines) {
      const words = line.split(/\s+/).slice(1);
      const key = surface.has(`${words[0]} ${words[1]}`) ? `${words[0]} ${words[1]}` : words[0];
      if (!surface.has(key)) {
        continue;
      }
      for (const flag of line.match(/--[\w-]+/g) ?? []) {
        assert.ok(surface.get(key).includes(flag), `${flag} is not a flag of "aidlc-sync ${key}" (${line})`);
      }
    }
  });

  test("documented outputs of status, verify, materialize --dry-run and doctor equal the built CLI", () => {
    const en = readDoc("en", "vendoring");
    for (const args of [["status"], ["verify"], ["materialize", "--dry-run"]]) {
      const result = runSync(args);
      assert.equal(result.status, 0, result.stderr);
      assert.ok(en.includes(`$ aidlc-sync ${args.join(" ")}\n${result.stdout}`), `output of aidlc-sync ${args.join(" ")}`);
    }
    const doctor = runSync(["doctor"]).stdout.replace(/\d+\.\d+\.\d+ \(required/g, "X.Y.Z (required");
    assert.ok(en.includes(`$ aidlc-sync doctor\n${doctor}`), "output of aidlc-sync doctor");
  });

  test("exit codes 0-6 with their names", () => {
    const en = readDoc("en", "vendoring");
    const source = readFileSync(join(ROOT, "integrations/specsmd/src/shared/exit-codes.ts"), "utf8");
    const block = /SYNC_EXIT = \{([\s\S]*?)\}/.exec(source)[1];
    for (const [, name, code] of block.matchAll(/(\w+): (\d+)/g)) {
      assert.match(en, new RegExp(`^\\| ${code} \\| \`${name}\` \\|`, "m"), `exit code ${code} ${name}`);
    }
  });

  test("upgrade procedure of design 9.2", () => {
    const text = code();
    for (const token of [
      "aidlc-sync upgrade --ref vX.Y.Z --dry-run",
      "aidlc-sync upgrade --ref vX.Y.Z",
      "aidlc-sync upgrade --continue",
      "aidlc-sync upgrade --abort",
      "aidlc-sync verify && npm run check",
      "chore(vendor): update specsmd aidlc flow to vX.Y.Z",
      "tdd-verified-construction-bolt",
    ]) {
      assert.ok(text.includes(token), token);
    }
  });

  test("worked conflict example with diff3 markers", () => {
    const blocks = parseMarkdown(readDoc("en", "vendoring")).blocks.map((block) => block.lines.join("\n"));
    assert.ok(
      blocks.some((block) => /^<{7} patched$/m.test(block) && /^\|{7} base$/m.test(block) && /^={7}$/m.test(block) && /^>{7} upstream$/m.test(block)),
      "diff3 example with labels patched/base/upstream",
    );
  });

  test("failure-mode table of design 3.8", () => {
    const en = readDoc("en", "vendoring");
    for (const token of [
      "npx specsmd install",
      "npx specsmd uninstall",
      "deleted-upstream",
      "--expect-tree",
      "vendor/specsmd/.lock",
      "-text",
      "materialize --force",
      "patch record",
    ]) {
      assert.ok(codeOf(en).includes(token), token);
    }
    const failureTable = parseMarkdown(en).tables.find((table) => table.rows.length >= 11 && table.rows[0] === 3);
    assert.ok(failureTable !== undefined, "a 3-column table with at least 10 failure modes");
  });

  test("known upstream issues not patched (design 3.4) and installer warning", () => {
    const text = code();
    for (const token of ["--last-stage", "updateUnitStatus", "bolt-plan.md", "construction-agent.md", "^(\\d{3})-(.+)$"]) {
      assert.ok(text.includes(token), token);
    }
    assert.ok(text.includes("npx specsmd install"));
    assert.ok(text.includes("npx specsmd uninstall"));
  });
});
