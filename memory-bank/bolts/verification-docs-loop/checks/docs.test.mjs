// EN: Acceptance checks of bolt verification-docs-loop (stories verification-loop-guide, verifier-roles-reference,
// EN: readme-bilingual-update). Run from the repository root after "npm ci":
// EN:   node --test memory-bank/bolts/verification-docs-loop/checks/
// RU: Приемочные проверки bolt verification-docs-loop (истории verification-loop-guide, verifier-roles-reference,
// RU: readme-bilingual-update). Запуск из корня репозитория после "npm ci":
// RU:   node --test memory-bank/bolts/verification-docs-loop/checks/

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
const GATE = join(ROOT, "integrations/specsmd/dist/bin/aidlc-gate.js");
const HOOK = join(ROOT, "integrations/specsmd/dist/bin/aidlc-hook.js");
const SYNC = join(ROOT, "integrations/specsmd/dist/bin/aidlc-sync.js");
const LANGS = ["en", "ru"];
const OTHER = { en: "ru", ru: "en" };

// EN: Documents of this bolt: three guides per language and the two README files.
// RU: Документы этого bolt: три руководства на язык и два README.
const GUIDES = ["loop", "roles", "configuration"];
const DOCS = [...GUIDES.map((guide) => ({ id: guide, path: (lang) => `docs/${lang}/verification/${guide}.md` })), {
  id: "readme",
  path: (lang) => (lang === "en" ? "README.md" : "README.ru.md"),
}];

// EN: All pages of the intent (design section 1). RU: Все страницы интента (дизайн, раздел 1).
const INTENT_PAGES = LANGS.flatMap((lang) =>
  ["aidlc/methodology", "aidlc/vendoring", "verification/loop", "verification/roles", "verification/configuration"].map(
    (page) => `docs/${lang}/${page}.md`,
  ),
);

// EN: Paths documented on purpose although they are absent on this branch: the calibration bolt is not merged yet
// EN: (story verifier-roles-reference, edge case "calibration bolt not finished").
// RU: Пути, документируемые намеренно, хотя на этой ветке их нет: bolt калибровки еще не влит
// RU: (история verifier-roles-reference, граничный случай "калибровка не завершена").
const ABSENT_BY_DESIGN = new Set([
  "memory-bank/verification-calibration/",
  "memory-bank/verification-calibration/runbook.md",
  "memory-bank/verification-calibration/reports/",
]);

function read(path) {
  return readFileSync(join(ROOT, path), "utf8");
}

function docOf(id) {
  const doc = DOCS.find((item) => item.id === id);
  assert.ok(doc !== undefined, id);
  return doc;
}

function readDoc(lang, id) {
  return read(docOf(id).path(lang));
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
  const sections = [{ title: "", level: 0, spans: [], links: [], lines: [] }];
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
        sections[sections.length - 1].lines.push(line);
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
      sections.push({ title: heading[2], level: heading[1].length, spans: [], links: [], lines: [] });
    }
    const section = sections[sections.length - 1];
    section.lines.push(line);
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
 * EN: Forbidden words in prose; in code only standalone words count (an identifier part next to - / . _ $ is allowed).
 * RU: Запрещенные слова в тексте; в коде учитываются только отдельные слова (часть идентификатора рядом с - / . _ $ допустима).
 */
function forbiddenHits(text) {
  const model = parseMarkdown(text);
  const hits = [];
  for (const pattern of FORBIDDEN) {
    for (const match of model.prose.matchAll(pattern)) {
      hits.push(`prose: "${match[0]}"`);
    }
  }
  const code = [...model.blocks.flatMap((block) => block.lines), ...model.sections.flatMap((section) => section.spans)];
  for (const line of code) {
    for (const pattern of FORBIDDEN) {
      for (const match of line.matchAll(pattern)) {
        const before = line[match.index - 1] ?? " ";
        const after = line[match.index + match[0].length] ?? " ";
        if (!/[-/._$]/.test(before) && !/[-/._]/.test(after)) {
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
  const prefixes = [".specsmd/", ".claude/", "vendor/", "integrations/", "memory-bank/", "docs/"];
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

// EN: Code of a document: fenced blocks and inline spans. RU: Код документа: блоки и inline-фрагменты.
function codeOf(text) {
  const model = parseMarkdown(text);
  return [...model.blocks.flatMap((block) => block.lines), ...model.sections.flatMap((section) => section.spans)].join(
    "\n",
  );
}

function enCode(id) {
  return codeOf(readDoc("en", id));
}

function run(script, args) {
  const result = spawnSync(process.execPath, [script, ...args], { cwd: ROOT, encoding: "utf8" });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

/**
 * EN: Commands and flags of a built CLI, read from `--help` (sub-commands included, e.g. `conflict resolve`).
 * RU: Команды и флаги собранной утилиты, прочитанные из `--help` (включая подкоманды, например `conflict resolve`).
 */
function cliSurface(script) {
  const commandsOf = (help) => {
    const section = /Commands:\n([\s\S]*?)\n\n/.exec(help);
    return section === null ? [] : [...section[1].matchAll(/^ {2}(\S+)/gm)].map((match) => match[1]);
  };
  const flagsOf = (help) => [...help.matchAll(/^\s+(?:-\w, )?(--[\w-]+)/gm)].map((match) => match[1]);
  const top = run(script, ["--help"]);
  assert.equal(top.status, 0, top.stderr);
  const surface = new Map();
  for (const command of commandsOf(top.stdout)) {
    const help = run(script, [command, "--help"]).stdout;
    const own = flagsOf(help);
    const subcommands = commandsOf(help);
    if (subcommands.length === 0 || own.some((flag) => flag === "--bolt")) {
      surface.set(command, own);
    }
    for (const sub of subcommands) {
      surface.set(`${command} ${sub}`, flagsOf(run(script, [command, sub, "--help"]).stdout));
    }
  }
  return surface;
}

let gateSurface = null;
function gate() {
  gateSurface ??= cliSurface(GATE);
  return gateSurface;
}

/**
 * EN: Every `aidlc-gate ...` invocation in code: command (with sub-command) and the flags it uses. An invocation starts
 * EN: a code line or span, or follows a path separator; `aidlc-gate` inside a quoted message is not an invocation.
 * RU: Каждый вызов `aidlc-gate ...` в коде: команда (с подкомандой) и используемые флаги. Вызов начинает строку или
 * RU: фрагмент кода либо идет после разделителя пути; `aidlc-gate` внутри цитируемого сообщения - не вызов.
 */
function gateInvocations(text) {
  const result = [];
  for (const line of codeOf(text).split("\n")) {
    for (const match of line.matchAll(/(?:^\s*|\/|=\S*\s)aidlc-gate\s+([a-z-]+)(?:\s+([a-z-]+))?([^`|;&]*)/g)) {
      const [, first, second, rest] = match;
      const flags = [...`${second ?? ""} ${rest}`.matchAll(/(?<![\w-])(--[a-z][\w-]*)/g)].map((m) => m[1]);
      result.push({ first, second, flags, line: line.trim() });
    }
  }
  return result;
}

describe("documents exist", () => {
  for (const lang of LANGS) {
    for (const doc of DOCS) {
      test(`${doc.path(lang)} exists`, () => {
        assert.ok(existsSync(join(ROOT, doc.path(lang))), `${doc.path(lang)} is missing`);
      });
    }
  }
});

describe("en/ru parity: identical structure and content", () => {
  for (const doc of DOCS) {
    test(`${doc.id}: same heading levels in the same order`, () => {
      assert.deepEqual(parseMarkdown(readDoc("ru", doc.id)).headings, parseMarkdown(readDoc("en", doc.id)).headings);
    });
    test(`${doc.id}: code blocks byte-identical (diagrams: same shape)`, () => {
      const en = parseMarkdown(readDoc("en", doc.id)).blocks;
      const ru = parseMarkdown(readDoc("ru", doc.id)).blocks;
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
    test(`${doc.id}: same tables (count, rows, columns)`, () => {
      const rows = (lang) => parseMarkdown(readDoc(lang, doc.id)).tables.map((table) => table.rows);
      assert.deepEqual(rows("ru"), rows("en"));
    });
    test(`${doc.id}: same inline code and links per section`, () => {
      const en = parseMarkdown(readDoc("en", doc.id)).sections;
      const ru = parseMarkdown(readDoc("ru", doc.id)).sections;
      assert.equal(ru.length, en.length);
      const localize = (link) => link.replace("/ru/", "/en/").replace("README.ru.md", "README.md");
      en.forEach((section, index) => {
        assert.deepEqual(sortedCopy(ru[index].spans), sortedCopy(section.spans), `inline code of section ${index}`);
        const enLinks = section.links.map(localize).filter((link) => !/README(\.ru)?\.md$/.test(link));
        const ruLinks = ru[index].links.map(localize).filter((link) => !/README(\.ru)?\.md$/.test(link));
        assert.deepEqual(sortedCopy(ruLinks), sortedCopy(enLinks), `links of section ${index}`);
      });
    });
  }
});

describe("links", () => {
  for (const lang of LANGS) {
    for (const doc of DOCS) {
      const path = doc.path(lang);
      test(`${path}: relative links resolve and stay in the same language`, () => {
        const model = parseMarkdown(readDoc(lang, doc.id));
        const base = posix.dirname(path);
        for (const link of model.sections.flatMap((section) => section.links)) {
          if (/^[a-z]+:/.test(link) || link.startsWith("#")) {
            continue;
          }
          const target = posix.normalize(posix.join(base, link.split("#")[0]));
          assert.ok(existsSync(join(ROOT, target)), `${link} -> ${target} does not exist`);
          if (target.startsWith("docs/")) {
            const isSwitch = target === docOf(doc.id).path(OTHER[lang]);
            assert.ok(isSwitch || target.startsWith(`docs/${lang}/`), `${link} leaves docs/${lang}/`);
          }
        }
      });
      test(`${path}: links to its translation`, () => {
        const model = parseMarkdown(readDoc(lang, doc.id));
        const base = posix.dirname(path);
        const targets = model.sections
          .flatMap((section) => section.links)
          .map((link) => posix.normalize(posix.join(base, link.split("#")[0])));
        assert.ok(targets.includes(doc.path(OTHER[lang])), "language switch link missing");
      });
    }
  }
  test("links from docs/*/aidlc/*.md into docs/*/verification/ resolve", () => {
    for (const lang of LANGS) {
      for (const page of ["methodology", "vendoring"]) {
        const path = `docs/${lang}/aidlc/${page}.md`;
        for (const match of read(path).matchAll(/\]\((\.\.\/verification\/[^)#\s]+)/g)) {
          const target = posix.normalize(posix.join(posix.dirname(path), match[1]));
          assert.ok(existsSync(join(ROOT, target)), `${path}: ${match[1]} -> ${target} does not exist`);
        }
      }
    }
  });
});

describe("CLAUDE.md section 1: no agent, model or assistant wording", () => {
  for (const lang of LANGS) {
    for (const doc of DOCS) {
      test(doc.path(lang), () => {
        assert.deepEqual(forbiddenHits(readDoc(lang, doc.id)), []);
      });
    }
  }
  test("the detector finds forbidden words in prose and standalone code", () => {
    assert.equal(forbiddenHits("The subagent runs.\n").length, 1);
    assert.equal(forbiddenHits("Роль агента.\n").length, 1);
    assert.equal(forbiddenHits("Runs on Opus with a prompt.\n").length, 2);
    assert.equal(forbiddenHits("Run `claude --resume`.\n").length, 1);
    assert.equal(forbiddenHits("```yaml\nmodel: sonnet\n```\n").length, 1);
    assert.deepEqual(
      forbiddenHits("AI-DLC uses `.claude/agents/aidlc-implementer.md`, `$CLAUDE_PROJECT_DIR`, `agent_type`.\n"),
      [],
    );
  });
});

describe("facts match the repository", () => {
  for (const lang of LANGS) {
    for (const doc of DOCS) {
      test(`${doc.path(lang)}: every concrete path in code exists`, () => {
        const missing = concretePaths(readDoc(lang, doc.id)).filter(
          (path) => !existsSync(join(ROOT, path)) && !ABSENT_BY_DESIGN.has(path),
        );
        assert.deepEqual(missing, []);
      });
      test(`${doc.path(lang)}: every aidlc-gate invocation uses a known command and known flags`, () => {
        const surface = gate();
        for (const call of gateInvocations(readDoc(lang, doc.id))) {
          const key = surface.has(`${call.first} ${call.second}`) ? `${call.first} ${call.second}` : call.first;
          assert.ok(surface.has(key), `unknown command in: ${call.line}`);
          const known = [...surface.get(key), "--json", "--log-level", "--help"];
          for (const flag of call.flags) {
            assert.ok(known.includes(flag), `unknown flag ${flag} of "${key}" in: ${call.line}`);
          }
        }
      });
    }
  }
});

describe("story verification-loop-guide", () => {
  const typeFile = ".specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md";

  test("the five stages with their names and stage ids", () => {
    const code = enCode("loop");
    const text = readDoc("en", "loop");
    const stages = [...read(typeFile).matchAll(/^### Stage \d+: (.+)$/gm)].map((match) => match[1].trim());
    assert.equal(stages.length, 5);
    for (const stage of stages) {
      assert.ok(text.includes(stage), `stage ${stage}`);
      assert.ok(code.includes(stage.toLowerCase()), `stage id ${stage.toLowerCase()}`);
    }
    for (const artifact of ["vc-01-plan.md", "vc-02-test-plan.md", "vc-03-implementation-notes.md", "vc-04-verification-report.md"]) {
      assert.ok(code.includes(artifact), artifact);
    }
  });

  test("every loop phase of aidlc-gate, and a diagram with all of them", () => {
    const help = run(GATE, ["phase", "--help"]).stdout;
    const phases = /--set <([^>]+)>/.exec(help)[1].split("|");
    assert.equal(phases.length, 12);
    const code = enCode("loop");
    for (const phase of phases) {
      assert.ok(code.includes(phase), `phase ${phase}`);
    }
    const diagrams = parseMarkdown(readDoc("en", "loop")).blocks.filter((block) => block.lang === "mermaid");
    assert.ok(
      diagrams.some((block) => phases.every((phase) => block.lines.join("\n").includes(phase))),
      "no diagram contains every phase",
    );
  });

  test("red gate classes and green gate steps", () => {
    const code = enCode("loop");
    for (const cls of ["assertion", "not-implemented", "passed", "build", "import", "panic", "timeout", "missing"]) {
      assert.ok(code.includes(cls), `red class ${cls}`);
    }
    for (const word of ["NotImplementedError", "ErrNotImplemented", "aidlc-traceability", "loop.max_red_attempts"]) {
      assert.ok(code.includes(word), word);
    }
    for (const step of [
      "tamper",
      "build",
      "typecheck",
      "lint",
      "test",
      "stability",
      "coverage",
      "mutation",
      "reviewed_tree",
      "changed_line_coverage",
      "changed_branch_coverage",
      "stability_runs",
      "loop.max_green_attempts",
    ]) {
      assert.ok(code.includes(step), `green step ${step}`);
    }
  });

  test("test lock and tamper detection", () => {
    const code = enCode("loop");
    for (const word of [
      "verification/test-lock.json",
      "aidlc-test-lock/v1",
      "epoch",
      "extension",
      "amendment",
      "special-casing",
      "catch-all-handler",
      "widened-tolerance",
    ]) {
      assert.ok(code.includes(word), word);
    }
    assert.match(readDoc("en", "loop"), /tamper[^\n]*`4`|exit code `4`|exit `4`/i);
  });

  test("findings ledger: statuses, verification statuses, a state diagram, load-bearing and repro-required", () => {
    const code = enCode("loop");
    for (const word of [
      "OPEN",
      "FIXED",
      "REFUTED",
      "ACCEPTED",
      "unverified",
      "confirmed",
      "refuted",
      "predates",
      "not-reproduced",
      "verification/findings.json",
      "review-findings.md",
      "regression_of",
      "fingerprint",
    ]) {
      assert.ok(code.includes(word), word);
    }
    const diagrams = parseMarkdown(readDoc("en", "loop")).blocks.filter((block) => block.lang === "mermaid");
    assert.ok(
      diagrams.some((block) => ["OPEN", "FIXED", "REFUTED", "ACCEPTED"].every((s) => block.lines.join("\n").includes(s))),
      "no ledger state diagram",
    );
  });

  test("termination rules: every reason code of aidlc-gate decide", () => {
    const source = read("integrations/specsmd/src/gate/loop/decide.ts");
    const codes = new Set([
      ...[...source.matchAll(/escalate\("([a-z-]+)"\)/g)].map((match) => match[1]),
      ...[...source.matchAll(/\["([a-z-]+)"\]/g)].map((match) => match[1]),
    ]);
    for (const reason of ["conflict", "clean", "budget", "open-load-bearing", "repro-required"]) {
      assert.ok(codes.has(reason), `source check: ${reason}`);
    }
    const code = enCode("loop");
    for (const reason of codes) {
      assert.ok(code.includes(reason), `reason code ${reason}`);
    }
    for (const limit of ["loop.max_rounds", "loop.max_fix_attempts", "loop.max_extra_rounds"]) {
      assert.ok(code.includes(limit), limit);
    }
  });

  test("checkpoints and escalation options", () => {
    const code = enCode("loop");
    for (const word of [
      "CP-A",
      "CP-B",
      "CP-C",
      "--name plan",
      "--name tests",
      "--name report",
      "--extra-round",
      "finding accept",
      "--kind deferred",
      "conflict resolve",
      "test-wrong",
      "spec-wrong",
      "implementation-wrong",
      "aidlc-gate abort",
      "awaiting-human",
    ]) {
      assert.ok(code.includes(word), word);
    }
  });

  test("end-to-end example from planning to bolt-complete.cjs follows scenario fix-converges", () => {
    const scenario = "integrations/specsmd/test/e2e/fix-converges.test.ts";
    assert.ok(existsSync(join(ROOT, scenario)));
    assert.ok(enCode("loop").includes(scenario), "the example names the scenario file");
    const steps = [
      /type: tdd-verified-construction-bolt/,
      /aidlc-gate init --bolt/,
      /aidlc-gate checkpoint --bolt \S+ --name plan/,
      /aidlc-gate phase --bolt \S+ --set test-authoring/,
      /aidlc-gate red --bolt \S+$/,
      /aidlc-gate lock --bolt/,
      /aidlc-gate checkpoint --bolt \S+ --name tests/,
      /aidlc-gate green --bolt/,
      /aidlc-gate ingest --bolt \S+ --round 1/,
      /aidlc-gate triage-plan --bolt/,
      /aidlc-gate tally --bolt \S+ --round 1/,
      /aidlc-gate decide --bolt/,
      /aidlc-gate red --bolt \S+ --findings/,
      /aidlc-gate lock --bolt/,
      /aidlc-gate green --bolt/,
      /aidlc-gate ingest --bolt \S+ --round 2/,
      /aidlc-gate tally --bolt \S+ --round 2/,
      /aidlc-gate decide --bolt/,
      /aidlc-gate render --bolt/,
      /aidlc-gate report --bolt/,
      /aidlc-gate checkpoint --bolt \S+ --name report/,
      /aidlc-gate complete-check --bolt/,
      /bolt-complete\.cjs/,
    ];
    const blocks = parseMarkdown(readDoc("en", "loop")).blocks.map((block) => block.lines.map((line) => line.trim()));
    const ordered = blocks.flat();
    let position = 0;
    for (const step of steps) {
      const found = ordered.findIndex((line, index) => index >= position && step.test(line));
      assert.ok(found !== -1, `step ${step} missing or out of order`);
      position = found + 1;
    }
    const text = readDoc("en", "loop");
    for (const word of ["exit code `3`", "FIXED", "clean"]) {
      assert.ok(text.includes(word), word);
    }
  });
});

describe("story verifier-roles-reference: roles.md", () => {
  const roleFiles = readdirSync(join(ROOT, ".claude/agents")).filter((name) => /^aidlc-.+\.md$/.test(name));

  test("each role: responsibility, inputs, outputs, tool restrictions, turn limit and output schema", () => {
    assert.equal(roleFiles.length, 6);
    const model = parseMarkdown(readDoc("en", "roles"));
    for (const file of roleFiles) {
      const name = file.replace(/\.md$/, "");
      const front = parseYaml(/^---\n([\s\S]*?)\n---/.exec(read(`.claude/agents/${file}`))[1]);
      const section = model.sections.find((item) => item.level === 3 && item.title.includes(name));
      assert.ok(section !== undefined, `no section for ${name}`);
      const body = section.lines.join("\n");
      for (const label of ["Responsibility", "Inputs", "Outputs", "Tool restrictions", "Output schema"]) {
        assert.ok(body.includes(`**${label}**`), `${name}: ${label}`);
      }
      assert.ok(body.includes(`.claude/agents/${file}`), `${name}: definition path`);
      assert.ok(body.includes(front.tools), `${name}: tools ${front.tools}`);
      assert.ok(body.includes(`\`maxTurns\` ${front.maxTurns}`), `${name}: maxTurns ${front.maxTurns}`);
      const skills = Array.isArray(front.skills) ? front.skills : [];
      for (const skill of skills) {
        assert.ok(body.includes(skill), `${name}: skill ${skill}`);
      }
    }
  });

  test("shared knowledge files of the roles", () => {
    const code = enCode("roles");
    for (const dir of readdirSync(join(ROOT, ".claude/skills")).filter((name) => name.startsWith("aidlc-"))) {
      assert.ok(code.includes(`.claude/skills/${dir}/SKILL.md`), dir);
    }
    assert.ok(code.includes(".claude/THIRD_PARTY_NOTICES.md"));
  });

  test("output schemas: every field and enum of aidlc-findings/v1 and aidlc-verdict/v1", () => {
    const code = enCode("roles");
    const findings = JSON.parse(read("integrations/specsmd/src/schema/findings.schema.json"));
    const verdict = JSON.parse(read("integrations/specsmd/src/schema/verdict.schema.json"));
    const fields = new Set();
    const enums = new Set();
    const walk = (node) => {
      if (Array.isArray(node)) {
        node.forEach(walk);
        return;
      }
      if (node === null || typeof node !== "object") {
        return;
      }
      for (const key of Object.keys(node.properties ?? {})) {
        fields.add(key);
      }
      for (const value of node.enum ?? []) {
        if (typeof value === "string") enums.add(value);
      }
      Object.values(node).forEach(walk);
    };
    walk(findings);
    walk(verdict);
    assert.ok(fields.size > 20);
    for (const field of fields) {
      assert.ok(code.includes(field), `field ${field}`);
    }
    for (const value of enums) {
      assert.ok(code.includes(value), `enum value ${value}`);
    }
    for (const id of ["aidlc-findings/v1", "aidlc-verdict/v1"]) {
      assert.ok(code.includes(id), id);
    }
  });

  test("severity levels and confidence bands", () => {
    const text = readDoc("en", "roles");
    for (const band of ["0.9-1.0", "0.8-0.9", "0.7-0.8", "below 0.7"]) {
      assert.ok(text.includes(band), band);
    }
  });

  test("calibration: runbook location, thresholds, links to the reports and their results", () => {
    const text = readDoc("en", "roles");
    const section = parseMarkdown(text).sections.find((item) => /calibration/i.test(item.title));
    assert.ok(section !== undefined, "calibration section");
    const body = section.lines.join("\n");
    for (const word of ["memory-bank/verification-calibration/", "runbook.md", "recall", "precision"]) {
      assert.ok(body.includes(word), word);
    }
    assert.match(body, /recall[^\n]*0\.7/);
    assert.match(body, /precision[^\n]*0\.8/);
    // EN: Every dated report is linked, and its recall and clean-control precision per role appear in the section.
    // RU: Каждый датированный отчет связан ссылкой, а его recall и precision на чистых примерах по ролям есть в разделе.
    const reports = readdirSync(join(ROOT, "memory-bank/verification-calibration/reports"))
      .filter((name) => /^\d{4}-\d{2}-\d{2}-calibration\.md$/.test(name))
      .sort();
    assert.ok(reports.length >= 2, "reports of calibration runs 1 and 2");
    for (const name of reports) {
      assert.ok(body.includes(`](../../../memory-bank/verification-calibration/reports/${name})`), `link to ${name}`);
      const report = read(`memory-bank/verification-calibration/reports/${name}`);
      for (const role of ["security", "functional", "edge-case"]) {
        const row = new RegExp(`^\\| ${role} \\| ([^|]+) \\| ([^|]+) \\|`, "m").exec(report);
        assert.ok(row !== null, `${name}: summary row of ${role}`);
        const line = section.lines.find((item) => item.startsWith(`| ${role} |`));
        assert.ok(line !== undefined, `result row of ${role}`);
        assert.ok(line.includes(row[1].trim()) && line.includes(row[2].trim()), `${name}: ${role} values in the section`);
      }
    }
  });
});

describe("story verifier-roles-reference: configuration.md", () => {
  test("every key of memory-bank/verification.yaml (schema aidlc-verification/v1)", () => {
    const schema = JSON.parse(read("integrations/specsmd/src/schema/verification-config.schema.json"));
    const keys = new Set();
    const walk = (node) => {
      if (node === null || typeof node !== "object") return;
      for (const key of Object.keys(node.properties ?? {})) keys.add(key);
      Object.values(node).forEach(walk);
    };
    walk(schema);
    const code = enCode("configuration");
    for (const key of keys) {
      assert.ok(code.includes(key), `config key ${key}`);
    }
  });

  test("every numeric default of thresholds and loop appears in the row of its key", () => {
    const source = read("integrations/specsmd/src/gate/tests/config.ts");
    const block = (name) => new RegExp(`const ${name} = \\{([\\s\\S]*?)\\n\\};`).exec(source)[1];
    const defaults = [...`${block("DEFAULT_THRESHOLDS")}\n${block("DEFAULT_LOOP")}\n${block("DEFAULT_BLOCKING")}`.matchAll(
      /^\s+(\w+): ([\d.]+),/gm,
    )].map((match) => [match[1], match[2]]);
    assert.ok(defaults.length >= 10);
    const rows = readDoc("en", "configuration").split("\n").filter((line) => line.startsWith("|"));
    for (const [key, value] of defaults) {
      const row = rows.find((line) => line.includes(`\`${key}\``) || line.includes(`.${key}\``));
      assert.ok(row !== undefined, `no table row for ${key}`);
      assert.ok(row.includes(`\`${value}\``), `default ${value} of ${key} in: ${row}`);
    }
  });

  test("every aidlc-gate command, sub-command and flag is documented", () => {
    const code = enCode("configuration");
    for (const [command, flags] of gate()) {
      assert.ok(code.includes(`aidlc-gate ${command}`), `command ${command}`);
      for (const flag of flags) {
        assert.ok(code.includes(flag), `flag ${flag} of ${command}`);
      }
    }
    for (const flag of ["--json", "--log-level"]) {
      assert.ok(code.includes(flag), flag);
    }
  });

  test("exit codes 0-7 of aidlc-gate with their names", () => {
    const source = read("integrations/specsmd/src/shared/exit-codes.ts");
    const names = [.../GATE_EXIT = \{([\s\S]*?)\}/.exec(source)[1].matchAll(/(\w+): (\d+)/g)];
    assert.equal(names.length, 8);
    const rows = readDoc("en", "configuration").split("\n").filter((line) => line.startsWith("|"));
    for (const [, name, code] of names) {
      const label = name.replace("_", "-");
      assert.ok(
        rows.some((row) => row.startsWith(`| \`${code}\``) && row.includes(`\`${label}\``)),
        `exit code ${code} ${label}`,
      );
    }
  });

  test("hooks: entries, events, matchers and timeouts of .claude/settings.json", () => {
    const code = enCode("configuration");
    const help = run(HOOK, ["--help"]).stdout;
    const entries = [...help.matchAll(/^ {2}([a-z-]+) {2,}/gm)].map((match) => match[1]);
    assert.equal(entries.length, 4);
    for (const entry of entries) {
      assert.ok(code.includes(`aidlc-hook ${entry}`), entry);
    }
    const settings = JSON.parse(read(".claude/settings.json"));
    for (const [event, groups] of Object.entries(settings.hooks)) {
      assert.ok(code.includes(event), event);
      for (const group of groups) {
        if (group.matcher !== undefined) assert.ok(code.includes(group.matcher), group.matcher);
        for (const hook of group.hooks) assert.ok(code.includes(`"timeout": ${hook.timeout}`), `${event} timeout`);
      }
    }
  });

  test("troubleshooting: deny messages, fail-closed behavior and missing dist/", () => {
    const text = readDoc("en", "configuration");
    for (const message of [
      "is managed by aidlc-gate",
      "is a locked test file in phase",
      "is a production file; in phase",
      "may write only its own output file",
      "records a human decision",
      "is not on the read-only allowlist",
      "complete-check fails",
      "it is not allowed while a verified bolt is active",
      "verification hooks are not built",
      'run "npm ci" at the repository root',
      "Write the",
      "which runs without a human",
    ]) {
      assert.ok(text.includes(message), message);
    }
    const sources = [
      "integrations/specsmd/src/hook/path-rules.ts",
      "integrations/specsmd/src/hook/bash-rules.ts",
      "integrations/specsmd/src/hook/session.ts",
      "integrations/specsmd/src/hook/subagent-stop.ts",
      "integrations/specsmd/bin/aidlc-hook",
    ]
      .map(read)
      .join("\n");
    for (const message of [
      "is managed by aidlc-gate",
      "is a locked test file in phase",
      "is a production file; in phase",
      "may write only its own output file",
      "records a human decision",
      "is not on the read-only allowlist",
      "complete-check fails",
      "it is not allowed while a verified bolt is active",
      "verification hooks are not built",
      "which runs without a human",
    ]) {
      assert.ok(sources.includes(message), `source check: ${message}`);
    }
    const code = enCode("configuration");
    for (const word of ["fail-closed", "AIDLC_LOG_LEVEL", "AIDLC_GATE_LOCK_TIMEOUT_MS", "AIDLC_CHANGED_FILES", "verification/.lock"]) {
      assert.ok(code.includes(word) || text.includes(word), word);
    }
  });

  test("bolt overrides in bolt.md", () => {
    const code = enCode("configuration");
    for (const word of ["verification:", "profile", "stub_files", "production_globs", "test_globs", "verification/state.json"]) {
      assert.ok(code.includes(word), word);
    }
  });
});

describe("story readme-bilingual-update", () => {
  test("purpose, quick start and links to every page of the intent", () => {
    for (const lang of LANGS) {
      const path = docOf("readme").path(lang);
      const model = parseMarkdown(readDoc(lang, "readme"));
      const code = codeOf(readDoc(lang, "readme"));
      for (const word of ["npm ci", "aidlc-sync", "verify", "tdd-verified-construction-bolt", "/specsmd-construction-agent"]) {
        assert.ok(code.includes(word), `${path}: ${word}`);
      }
      const targets = model.sections
        .flatMap((section) => section.links)
        .filter((link) => !/^[a-z]+:/.test(link))
        .map((link) => posix.normalize(link.split("#")[0]));
      for (const page of INTENT_PAGES.filter((item) => item.startsWith(`docs/${lang}/`))) {
        assert.ok(targets.includes(page), `${path}: link to ${page}`);
      }
      for (const target of targets.filter((item) => item.startsWith("docs/"))) {
        assert.ok(INTENT_PAGES.includes(target), `${path}: ${target} is not a page of this intent`);
      }
    }
  });

  test("the quick start commands work on this repository", () => {
    const result = run(SYNC, ["verify"]);
    assert.equal(result.status, 0, result.stderr);
    for (const lang of LANGS) {
      assert.ok(codeOf(readDoc(lang, "readme")).includes("integrations/specsmd/bin/aidlc-sync verify"), lang);
    }
  });
});
