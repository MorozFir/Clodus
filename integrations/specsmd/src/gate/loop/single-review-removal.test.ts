// EN: Tests of the removal of the review mode from the methodology (review-mode-removal AC-1, AC-2, plan design
// EN: decision 7): the bolt type, its templates, the construction skills and agent, the worker brief of
// EN: `aidlc-run start` and `memory-bank/verification.yaml` carry no token of the removed per-round mode, the
// EN: single-round settings replace the round limits, and the English and Russian docs mirror each other.
// RU: Тесты удаления режима проверки из методологии (review-mode-removal AC-1, AC-2, проектное решение 7 плана): тип
// RU: болта, его шаблоны, навыки и агент конструирования, задание рабочего `aidlc-run start` и
// RU: `memory-bank/verification.yaml` не содержат признаков удаленного режима по раундам, настройки единственного раунда
// RU: заменяют лимиты раундов, а английская и русская документация зеркальны.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { renderBrief } from "../../run/brief.js";
import type { Backend } from "../../run/types.js";
import { REPOSITORY_ROOT } from "../../shared/test-helpers.js";
import { parseVerificationConfig } from "../tests/config.js";
import type { Loose } from "./test-helpers.js";

const TYPE = "tdd-verified-construction-bolt";
const TYPES_DIR = ".specsmd/aidlc/templates/construction/bolt-types";
const TYPE_FILE = `${TYPES_DIR}/${TYPE}.md`;
const TEMPLATES_DIR = `${TYPES_DIR}/${TYPE}`;
const SKILLS_DIR = ".specsmd/aidlc/skills";
const AGENT_FILES = [
  ".specsmd/aidlc/agents/construction-agent.md",
  ".claude/agents/specsmd-construction-agent.md",
];
const VERIFICATION_FILE = "memory-bank/verification.yaml";
const BACKENDS: readonly Backend[] = ["orca", "subagent", "session"];

// EN: Tokens of the removed review mode and of the round limits; `review:` counts as a key at the start of a line
// EN: or in inline code, so prose such as "inception review:" is not a token.
// RU: Признаки удаленного режима проверки и лимитов раундов; `review:` считается ключом в начале строки или во
// RU: встроенном коде, поэтому текст вида "inception review:" признаком не является.
const TOKENS: readonly { name: string; pattern: RegExp }[] = [
  { name: "review: key", pattern: /^\s*review:/m },
  { name: "`review:` in code", pattern: /`review:/ },
  { name: "per-round", pattern: /per-round/ },
  { name: "end-of-bolt", pattern: /end-of-bolt/ },
  { name: "loop.max_rounds", pattern: /loop\.max_rounds/ },
  { name: "max_extra_rounds", pattern: /max_extra_rounds/ },
  { name: "extra round", pattern: /extra round/i },
];

function read(path: string): string {
  return readFileSync(join(REPOSITORY_ROOT, path), "utf8");
}

// EN: Repository-relative paths of the files below `dir`.
// RU: Пути файлов внутри `dir` относительно репозитория.
function filesBelow(dir: string): string[] {
  const full = join(REPOSITORY_ROOT, dir);
  if (!existsSync(full)) {
    return [];
  }
  return readdirSync(full).flatMap((name) => {
    const path = `${dir}/${name}`;
    return statSync(join(REPOSITORY_ROOT, path)).isDirectory()
      ? filesBelow(path)
      : [path];
  });
}

async function briefs(): Promise<Record<string, string>> {
  const entries: [string, string][] = [];
  for (const backend of BACKENDS) {
    const text = await renderBrief({
      root: REPOSITORY_ROOT,
      bolt: "demo-unit-runner-1a2b3c4d",
      intent: "demo-intent-1a2b3c4d",
      unit: "demo-unit",
      type: TYPE,
      stories: ["demo-story"],
      worktree: "/tmp/demo-worktree",
      backend,
    });
    entries.push([`worker brief (${backend})`, text]);
  }
  return Object.fromEntries(entries);
}

// EN: Heading levels in order and the number of fenced blocks of a Markdown text; headings inside fences are skipped.
// RU: Уровни заголовков по порядку и число блоков кода текста Markdown; заголовки внутри блоков кода пропускаются.
function structureOf(text: string): { headings: number[]; fences: number } {
  const headings: number[] = [];
  let fences = 0;
  let inFence = false;
  for (const line of text.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) {
      if (!inFence) {
        fences += 1;
      }
      inFence = !inFence;
      continue;
    }
    const heading = /^(#{1,6})\s/.exec(line);
    if (!inFence && heading?.[1] !== undefined) {
      headings.push(heading[1].length);
    }
  }
  return { headings, fences };
}

describe("review-mode-removal AC-1 the removed review mode leaves no trace", () => {
  it("review-mode-removal AC-1 the bolt type, its templates, the construction skills and agents, the worker brief and verification.yaml carry no removed review-mode token", async () => {
    const files = [
      TYPE_FILE,
      ...filesBelow(TEMPLATES_DIR),
      ...filesBelow(SKILLS_DIR),
      ...AGENT_FILES,
      VERIFICATION_FILE,
    ];
    expect(files.length).toBeGreaterThan(5);
    const texts: Record<string, string> = {
      ...Object.fromEntries(files.map((path) => [path, read(path)])),
      ...(await briefs()),
    };

    const offenders: string[] = [];
    for (const [source, text] of Object.entries(texts)) {
      for (const token of TOKENS) {
        if (token.pattern.exec(text) !== null) {
          offenders.push(`${source}: ${token.name}`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });

  it("review-mode-removal AC-1 the single-round settings replace the round limits in verification.yaml, the bolt type and the worker brief", async () => {
    const yaml = read(VERIFICATION_FILE);
    const raw = parse(yaml) as Loose;
    const loop = (raw["loop"] ?? {}) as Loose;
    expect(loop).not.toHaveProperty("max_rounds");
    expect(loop).not.toHaveProperty("max_extra_rounds");
    expect(Number.isInteger(loop["max_fix_passes"])).toBe(true);
    expect(Number(loop["max_fix_passes"])).toBeGreaterThanOrEqual(1);
    const parsed = parseVerificationConfig(yaml, VERIFICATION_FILE);
    expect((parsed.loop as unknown as Loose)["max_fix_passes"]).toBe(
      loop["max_fix_passes"],
    );

    const type = read(TYPE_FILE);
    expect(type).toContain("max_fix_passes");
    expect(type).toContain("aidlc-gate fix-pass");
    expect(type).toContain("--recommendation");
    expect(type).toContain("review after bolt end");

    for (const [name, text] of Object.entries(await briefs())) {
      expect(text, name).toMatch(/single review round/i);
    }
  });
});

describe("review-mode-removal AC-2 the docs describe the single review round in both languages", () => {
  it("review-mode-removal AC-2 English and Russian verification docs and human-interface mirror each other and describe the single review round", () => {
    const en = filesBelow("docs/en/verification")
      .map((path) => path.slice("docs/en/verification/".length))
      .sort();
    const ru = filesBelow("docs/ru/verification")
      .map((path) => path.slice("docs/ru/verification/".length))
      .sort();
    expect(en.length).toBeGreaterThan(0);
    expect(ru).toEqual(en);

    const pairs = [
      ...en.map((name) => [
        `docs/en/verification/${name}`,
        `docs/ru/verification/${name}`,
      ]),
      [
        "docs/en/execution/human-interface.md",
        "docs/ru/execution/human-interface.md",
      ],
    ];
    for (const [english = "", russian = ""] of pairs) {
      expect(structureOf(read(russian)), russian).toEqual(
        structureOf(read(english)),
      );
    }

    const verification = (lang: string): string =>
      en.map((name) => read(`docs/${lang}/verification/${name}`)).join("\n");
    expect(verification("en")).toMatch(/single review round/i);
    for (const lang of ["en", "ru"]) {
      const text = verification(lang);
      expect(text, lang).toContain("aidlc-gate fix-pass");
      expect(text, lang).toContain("max_fix_passes");
      expect(text, lang).toContain("rule_version");
      const human = read(`docs/${lang}/execution/human-interface.md`);
      expect(human, lang).toContain("--recommendation");
      expect(human, lang).toContain("review after bolt end");
    }
    expect(read("docs/en/execution/human-interface.md")).toMatch(
      /single review round/i,
    );
  });
});
