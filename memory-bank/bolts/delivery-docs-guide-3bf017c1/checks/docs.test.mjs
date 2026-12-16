// EN: Acceptance checks of bolt delivery-docs-guide-3bf017c1 (stories construction-autonomous-delivery and
// EN: autonomous-publish-docs). Documentation-only bolt: no project suite is required; run from the repository root with:
// EN:   node --test memory-bank/bolts/delivery-docs-guide-3bf017c1/checks/
// RU: Приемочные проверки bolt delivery-docs-guide-3bf017c1 (истории construction-autonomous-delivery и
// RU: autonomous-publish-docs). Bolt только документации: полный набор проверок проекта не требуется; запуск из корня
// RU: репозитория:
// RU:   node --test memory-bank/bolts/delivery-docs-guide-3bf017c1/checks/

import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";

import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";

// EN: Repository root = git top level of this file. RU: Корень репозитория = git top level этого файла.
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: HERE, encoding: "utf8" }).trim();
const SYNC = join(ROOT, "integrations/specsmd/bin/aidlc-sync");
const LANGS = ["en", "ru"];
const OTHER = { en: "ru", ru: "en" };

// EN: Documents changed by this bolt with en/ru mirrors. RU: Документы, измененные этим bolt, с зеркалами en/ru.
const DOCS = [
  "git/workflow",
  "git/cli",
  "git/hooks",
  "git/configuration",
  "execution/human-interface",
  "execution/guide",
  "guards",
].map((id) => ({
  id,
  path: (lang) => `docs/${lang}/${id}.md`,
}));
DOCS.push({
  id: "readme",
  path: (lang) => (lang === "en" ? "README.md" : "README.ru.md"),
});

// EN: Inline code spans translated in the mirrored page before this bolt (intentional exceptions to token parity).
// RU: Inline-фрагменты кода, переведенные в зеркальной странице до этого bolt (намеренные исключения из паритета токенов).
const TRANSLATED_SPANS = {
  "execution/guide": [
    { lang: "ru", text: "worktree" },
  ],
  "git/cli": [
    { lang: "en", text: "bolt/<directory name>" },
    { lang: "ru", text: "bolt/<имя каталога>" },
  ],
};

// EN: Exact old statements that must be absent after this bolt. RU: Точные прежние утверждения, которых не должно быть.
const FORBIDDEN_OLD = [
  /Push and MR\/PR stay human at every level/i,
  /Push and MR\/PR creation are human-only/i,
  /Push and MR\/PR creation are never automatic/i,
  /Push и создание MR\/PR никогда/i,
  /`publish` is\s+human-only\s*\(/i,
  /`publish` доступен\s+только человеку/i,
  /This command is human-only \(see/i,
];

function read(path) {
  return readFileSync(join(ROOT, path), "utf8");
}

// EN: Collapse line wrapping so required phrases are checked independently of paragraph width.
// RU: Схлопывание переносов строк, чтобы обязательные фразы проверялись независимо от ширины абзаца.
function squash(text) {
  return text.replace(/\s+/g, " ").trim();
}

function parseMarkdown(text) {
  const lines = text.split("\n");
  const headings = [];
  const headingTitles = [];
  const blocks = [];
  const tables = [];
  const sections = [];
  const proseLines = [];
  let fence = null;
  let table = null;
  let current = { title: "", level: 0, lines: [] };
  let inFence = false;
  for (const line of lines) {
    if (inFence) {
      if (/^```\s*$/.test(line)) {
        blocks.push(fence);
        fence = null;
        inFence = false;
      } else {
        fence.lines.push(line);
      }
      continue;
    }
    const open = /^```(\S*)\s*$/.exec(line);
    if (open !== null) {
      fence = { lang: open[1], lines: [] };
      table = null;
      inFence = true;
      continue;
    }
    proseLines.push(line);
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
      headingTitles.push(heading[2]);
      if (current.level !== 0) {
        sections.push(current);
      }
      current = { title: heading[2], level: heading[1].length, lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  assert.equal(fence, null, "unterminated code fence");
  if (current.level !== 0) {
    sections.push(current);
  }
  const spans = [...proseLines.join("\n").matchAll(/`([^`]+)`/g)].map((match) =>
    match[1].replace(/\s+/g, " ").trim(),
  );
  const links = [];
  for (const line of proseLines) {
    for (const match of line.replace(/`[^`]+`/g, "").matchAll(/\]\(([^)\s]+)\)/g)) {
      links.push(match[1]);
    }
  }
  return { headings, headingTitles, blocks, tables, sections, spans, links, prose: proseLines.join("\n") };
}

function sectionBody(text, predicate) {
  const model = parseMarkdown(text);
  const section = model.sections.find(predicate);
  assert.ok(section !== undefined, "section not found");
  return squash(section.lines.join("\n"));
}

function normalizeBlockLines(block) {
  if (block.lang === "mermaid" || block.lang === "text" || block.lang === "sh" || block.lang === "shell" || block.lang === "bash") {
    return block.lines.map((line) => line.replace(/\s+#.*$/, ""));
  }
  return block.lines;
}

function hasAll(text, items, label = "") {
  const flat = squash(text);
  for (const item of items) {
    assert.ok(flat.includes(squash(item)), `${label}: missing "${item}"`);
  }
}

function ordered(text, items, label = "") {
  const flat = squash(text);
  let position = -1;
  for (const item of items) {
    const next = flat.indexOf(squash(item), position + 1);
    assert.ok(next > position, `${label}: "${item}" missing or out of order`);
    position = next;
  }
}

describe("documents exist", () => {
  const files = [
    ...LANGS.flatMap((lang) => DOCS.map((doc) => doc.path(lang))),
    "CLAUDE.md",
    "memory-bank/autonomy.yaml",
    ".specsmd/aidlc/agents/construction-agent.md",
    ".specsmd/aidlc/skills/construction/bolt-start.md",
    "third_party/specsmd/UPSTREAM.yaml",
    "third_party/specsmd/patches/autonomous-delivery.patch",
  ];
  for (const file of [...new Set(files)]) {
    test(`${file} exists`, () => {
      assert.ok(existsSync(join(ROOT, file)), `${file} is missing`);
    });
  }
});

describe("en/ru parity: identical structure and content", () => {
  for (const doc of DOCS) {
    test(`${doc.id}: same heading levels and same code-shaped titles in the same order`, () => {
      const en = parseMarkdown(read(doc.path("en")));
      const ru = parseMarkdown(read(doc.path("ru")));
      assert.deepEqual(ru.headings, en.headings);
      assert.equal(ru.headingTitles.length, en.headingTitles.length);
      // EN: Headings with inline code keep the same code tokens; the other headings are translated.
      // RU: Заголовки с inline-кодом сохраняют те же токены кода; остальные заголовки переведены.
      const tokensOf = (title) => [...title.matchAll(/`([^`]+)`/g)].map((match) => match[1]).sort();
      en.headingTitles.forEach((title, index) => {
        assert.deepEqual(tokensOf(ru.headingTitles[index]), tokensOf(title), `heading ${index}: "${title}"`);
      });
    });
    test(`${doc.id}: code blocks have the same languages and commands`, () => {
      const en = parseMarkdown(read(doc.path("en"))).blocks;
      const ru = parseMarkdown(read(doc.path("ru"))).blocks;
      assert.equal(ru.length, en.length, "number of code blocks");
      en.forEach((block, index) => {
        const other = ru[index];
        assert.equal(other.lang, block.lang, `block ${index} language`);
        if (block.lang === "mermaid") {
          assert.equal(other.lines.length, block.lines.length, `diagram ${index} line count`);
          const arrows = (lines) => lines.join("\n").match(/-->|---|==>/g)?.length ?? 0;
          assert.equal(arrows(other.lines), arrows(block.lines), `diagram ${index} edges`);
        } else {
          assert.deepEqual(normalizeBlockLines(other), normalizeBlockLines(block), `block ${index} differs`);
        }
      });
    });
    test(`${doc.id}: same tables (count, rows, columns)`, () => {
      const rows = (lang) => parseMarkdown(read(doc.path(lang))).tables.map((table) => table.rows);
      assert.deepEqual(rows("ru"), rows("en"));
    });
    test(`${doc.id}: same inline code tokens and links`, () => {
      const allowed = { en: new Set(), ru: new Set() };
      for (const exception of TRANSLATED_SPANS[doc.id] ?? []) {
        allowed[exception.lang].add(exception.text);
      }
      const en = parseMarkdown(read(doc.path("en")));
      const ru = parseMarkdown(read(doc.path("ru")));
      const minusAllowed = (items, set) => {
        const remaining = [...items];
        for (const item of set) {
          const index = remaining.indexOf(item);
          assert.notEqual(index, -1, `allowlisted token "${item}" not found`);
          remaining.splice(index, 1);
        }
        return [...new Set(remaining)].sort();
      };
      assert.deepEqual(
        minusAllowed(ru.spans, allowed.ru),
        minusAllowed(en.spans, allowed.en),
        "inline code tokens of ru and en differ",
      );
      const localize = (link) => link.replace("/ru/", "/en/").replace("README.ru.md", "README.md");
      const enLinks = [...new Set(en.links.map(localize))].sort();
      const ruLinks = [...new Set(ru.links.map(localize))].sort();
      assert.deepEqual(ruLinks, enLinks, "links differ after localizing ru targets");
    });
  }
});

describe("local links and language boundaries", () => {
  for (const doc of DOCS) {
    for (const lang of LANGS) {
      test(`${doc.path(lang)}: relative links resolve and stay in the same language`, () => {
        const path = doc.path(lang);
        const model = parseMarkdown(read(path));
        const base = posix.dirname(path);
        const switchTarget = doc.path(OTHER[lang]);
        for (const link of model.links) {
          if (/^[a-z]+:/.test(link) || link.startsWith("#")) {
            continue;
          }
          const target = posix.normalize(posix.join(base, link.split("#")[0]));
          assert.ok(existsSync(join(ROOT, target)), `${path}: ${link} -> ${target} does not exist`);
          if (target.startsWith("docs/")) {
            const allowed = target.startsWith(`docs/${lang}/`) || target === switchTarget;
            assert.ok(allowed, `${path}: link ${link} leaves docs/${lang}/`);
          }
          if (target.startsWith("README")) {
            assert.ok(target === "README.md" || target === "README.ru.md", `${path}: bad README link ${link}`);
          }
        }
      });
      test(`${doc.path(lang)}: has a link to its translation`, () => {
        const path = doc.path(lang);
        const model = parseMarkdown(read(path));
        const base = posix.dirname(path);
        const targets = model.links.map((link) => {
          if (/^[a-z]+:/.test(link) || link.startsWith("#")) {
            return link;
          }
          return posix.normalize(posix.join(base, link.split("#")[0]));
        });
        assert.ok(targets.includes(doc.path(OTHER[lang])), `${path}: no link to ${doc.path(OTHER[lang])}`);
      });
    }
  }
});

describe("autonomous-publish-docs", () => {
  test("CLAUDE.md section 3 matches FR-8", () => {
    const text = read("CLAUDE.md");
    const section = sectionBody(text, (item) => item.level === 2 && item.title.startsWith("3. "));
    hasAll(
      section,
      [
        "Push, MR/PR creation and merge into the target branch are done by the developer",
        "main session of an",
        "intent at level `autonomous` through `aidlc-git publish` and `aidlc-git pr merge`",
        "Release, hotfix and targets in",
        "stay human-only",
      ],
      "CLAUDE.md section 3",
    );
    for (const pattern of FORBIDDEN_OLD) {
      assert.doesNotMatch(section, pattern);
    }
  });

  test("memory-bank/autonomy.yaml comments list delegated delivery and stay schema-valid", () => {
    const text = read("memory-bank/autonomy.yaml");
    const en = squash(
      text
        .split("\n")
        .filter((line) => line.startsWith("# EN:"))
        .map((line) => line.slice(5))
        .join("\n"),
    );
    const ru = squash(
      text
        .split("\n")
        .filter((line) => line.startsWith("# RU:"))
        .map((line) => line.slice(5))
        .join("\n"),
    );
    hasAll(
      en,
      [
        "push/MR/merge of an intent are delegated",
        "release/hotfix,",
        "stay with the human",
        "`aidlc-git publish --intent <id> --confirm`",
        "`aidlc-git pr merge --intent <id> --confirm`",
        "from the main session",
        "with an allowed target",
        "release/hotfix and targets in `main` stay human-only",
      ],
      "autonomy.yaml EN",
    );
    hasAll(
      ru,
      [
        "push/MR/слияние намерения делегируются",
        "release/hotfix,",
        "остаются у человека",
        "`aidlc-git publish --intent <id> --confirm`",
        "`aidlc-git pr merge --intent <id> --confirm`",
        "из основной сессии",
        "при допустимой целевой ветке",
        "release/hotfix и цели в `main` доступны только человеку",
      ],
      "autonomy.yaml RU",
    );
    const parsed = parseYaml(text);
    assert.equal(parsed.schema, "aidlc-autonomy/v1");
    assert.ok(["supervised", "assisted", "autonomous"].includes(parsed.default_level));
    assert.deepEqual(Object.keys(parsed).sort(), ["default_level", "schema"]);
  });

  test("README.md and README.ru.md describe developer and autonomous delivery together", () => {
    for (const lang of LANGS) {
      const text = read(lang === "en" ? "README.md" : "README.ru.md");
      hasAll(
        text,
        [
          "`aidlc-git publish --confirm`",
          "`aidlc-git pr merge --confirm`",
          "`autonomous`",
          "`main`",
          "`merge_request.require_ci`",
          "`merge_request.ci_wait_ms`",
        ],
        `README ${lang}`,
      );
      if (lang === "en") {
        hasAll(text, ["done by the developer with", "or by the main session of an intent at level", "stay human-only"], "README en");
      } else {
        hasAll(
          text,
          ["выполняет разработчик командами", "либо основная сессия намерения на уровне", "остаются только за человеком"],
          "README ru",
        );
      }
    }
  });

  test("git workflow describes lifecycle, delivery branches, re-run, failure report and merge preconditions", () => {
    for (const lang of LANGS) {
      const text = read(`docs/${lang}/git/workflow.md`);
      hasAll(
        text,
        [
          "### 6.8",
          "`aidlc-git publish --intent <intent-id> --confirm`",
          "`aidlc-git pr merge --intent <intent-id> --confirm`",
          "`aidlc-git publish --intent --confirm`",
          "`aidlc-git pr merge --intent --confirm`",
          "`merge_request.require_ci`",
          "`merge_request.ci_wait_ms`",
          "--match-head-commit <sha>",
          "`--admin`",
          "`--auto`",
          "`--squash`",
          "`--rebase`",
          "`--delete-branch`",
          "suite-results/<sha>.json",
          "`aidlc-git intent finish`",
          "`git push`",
          "`gh pr create`",
          "`gh pr merge`",
          "`glab mr create`",
          "`glab mr merge`",
        ],
        `workflow ${lang}`,
      );
      if (lang === "en") {
        hasAll(
          text,
          [
            "| 9. Publish |",
            "| 10. Merge |",
            "main session of an intent at level `autonomous`",
            "not a protected branch other than `target_branch`",
            "Release, hotfix, raw `git push`",
            "On any failure the agent stops, passes the failure report to the developer and ends the intent flow",
            "it does not retry with other flags, force-push, rebase, close or edit the MR/PR, and the MR/PR stays open",
            "Re-running `publish --intent --confirm`",
            "skips those steps and creates no second MR/PR",
            "a remote topic branch that differs from the local tip by a non-fast-forward fails without force",
            "checks the preconditions in order and stops at the first failure",
            "`success`, `skipped` and `neutral` pass",
          ],
          "workflow en",
        );
      } else {
        hasAll(
          text,
          [
            "| 9. Публикация |",
            "| 10. Слияние |",
            "основная сессия намерения на уровне `autonomous`",
            "не являющейся защищенной веткой, кроме `target_branch`",
            "Release, hotfix, голые `git push`",
            "передает отчет о сбое разработчику и завершает поток намерения",
            "не повторяет попытку с другими флагами, не делает force-push, rebase, не закрывает и не редактирует MR/PR",
            "MR/PR остается открытым",
            "Повторный `publish --intent --confirm`",
            "пропускает эти шаги и не создает второй MR/PR",
            "отличающаяся от локальной вершины не-fast-forward, приводит к отказу без force",
            "проверяет предпосылки по порядку и останавливается на первой ошибке",
            "`success`, `skipped` и `neutral` проходят",
          ],
          "workflow ru",
        );
      }
    }
  });

  test("CLI reference adds section 3.12 pr merge, shifts later sections and documents the contract", () => {
    for (const lang of LANGS) {
      const text = read(`docs/${lang}/git/cli.md`);
      for (const heading of [
        "### 3.12 pr merge",
        "### 3.13 release start, release finish",
        "### 3.14 hotfix start, hotfix finish",
        "### 3.15 config init",
        "### 3.16 hooks",
      ]) {
        assert.ok(text.includes(heading), `cli ${lang}: missing heading ${heading}`);
      }
      assert.ok(
        parseMarkdown(text).sections.some((section) => section.level === 3 && section.title === "3.12 pr merge"),
        `cli ${lang}: pr merge section`,
      );
      assert.ok(
        parseMarkdown(text).sections.some((section) => section.level === 3 && section.title === "3.13 release start, release finish"),
        `cli ${lang}: release section renumbered`,
      );
      hasAll(
        text,
        [
          "aidlc-git pr merge --intent <intent-id> [--confirm]",
          "`pr list --head <topic> --base <target> --state open --json number,url,headRefOid,mergeable`",
          "`pr checks <number> --json name,state`",
          "`MERGEABLE`",
          "`gh pr merge <number> --merge --match-head-commit <sha>`",
          "`glab mr merge <iid> --sha <sha> --yes`",
          "`--admin`",
          "`--auto`",
          "`--squash`",
          "`--rebase`",
          "`--delete-branch`",
          "`aidlc-git intent finish`",
          "`success`",
          "`skipped`",
          "`neutral`",
          "`pending`",
          "`in_progress`",
          "`queued`",
          "`waiting`",
          "`requested`",
          "`expected`",
          "`failure`",
          "`cancelled`",
          "`timed_out`",
          "`action_required`",
          "`startup_failure`",
          "`stale`",
          "`error`",
          "merge_request.ci_wait_ms",
          "merge_request.require_ci",
          "suite-results/<sha>.json",
          "`aidlc-git publish --intent <intent-id> --confirm`",
        ],
        `cli ${lang}`,
      );
      if (lang === "en") {
        hasAll(
          text,
          [
            "Without `--confirm` the command prints the preconditions with their state",
            "never polls CI",
            "a pending check counts",
            "checks the preconditions in order and stops at the first failure with exit code `3`",
            "exactly one open MR/PR",
            "local topic tip and the remote topic branch tip",
            "passing local suite result",
            "mergeable without conflicts",
            "Under a worker role `pr merge --confirm` exits `3` with the worker-role refusal",
            "This command is human-only with one exception",
            "`glab mr merge <iid> --sha <sha> --yes`",
            "exits `1` and prints the failure report",
            "the MR/PR URL and the merge commit",
            "an intent without a `git:` block",
            "at least 10 s",
            "Exit codes: `0` success; `2` a missing `--intent`",
          ],
          "cli en",
        );
      } else {
        hasAll(
          text,
          [
            "Без `--confirm` команда печатает предпосылки с их состоянием",
            "никогда не опрашивает CI",
            "в пробном запуске ожидающая проверка считается невыполненным условием",
            "проверяет предпосылки по порядку и останавливается на первой ошибке с кодом завершения `3`",
            "существует ровно один открытый MR/PR",
            "локальной вершине тематической ветки и удаленной вершине тематической ветки",
            "успешный локальный результат набора проверок",
            "слить без конфликтов",
            "Под ролью рабочего `pr merge --confirm` завершается с кодом `3` с отказом по роли рабочего",
            "Команда доступна только человеку, с одним исключением",
            "`glab mr merge <iid> --sha <sha> --yes`",
            "завершается кодом `1` и печатает отчет о сбое",
            "URL MR/PR и коммит слияния",
            "Намерение без блока `git:`",
            "не менее 10 с",
            "Коды завершения: `0` успех; `2` отсутствует `--intent`",
          ],
          "cli ru",
        );
      }
    }
  });

  test("hooks reference documents human-only row, delegation conditions, parity and troubleshooting", () => {
    for (const lang of LANGS) {
      const text = read(`docs/${lang}/git/hooks.md`);
      const row = text.split("\n").find((line) => line.startsWith("| `human-only` |"));
      assert.ok(row !== undefined, `hooks ${lang}: human-only row`);
      hasAll(
        row,
        [
          "`aidlc-git publish --confirm`",
          "`aidlc-git pr merge --confirm`",
          "`git push`",
          "`gh pr create`",
          "`gh pr merge`",
          "`glab mr create`",
          "`glab mr merge`",
          "`autonomous`",
          "`aidlc-git publish --intent <id> --confirm`",
          "`aidlc-git pr merge --intent <id> --confirm`",
          "`target_branch`",
          "`main`",
        ],
        `hooks ${lang} human-only row`,
      );
      hasAll(
        text,
        [
          "`agentId`",
          "`AIDLC_ROLE`",
          "`--intent`",
          "`memory-bank/git.yaml`",
          "`aidlc-run decide-allowed --kind push-mr --command",
          "`--kind push-mr`",
          "`git guard [human-only]",
          "`aidlc-git publish --intent <id> --confirm`",
          "`aidlc-git pr merge --intent <id> --confirm`",
        ],
        `hooks ${lang}`,
      );
      if (lang === "en") {
        hasAll(
          text,
          [
            "with one static `--intent` value",
            "no second `--intent` or second delivery command on the line",
            "not a protected branch other than `target_branch`",
            "`main` is denied and `dev` and non-protected branches are allowed",
            "An unreadable intent, level or target",
            "uses the same predicate and gives the same answer as the hook",
            "without `--command` stays a human decision",
            "Raising the level stays a human decision",
          ],
          "hooks en",
        );
      } else {
        hasAll(
          text,
          [
            "с одним статическим значением `--intent`",
            "нет второго `--intent` или второй команды доставки",
            "не защищенная ветка, кроме `target_branch`",
            "`main` запрещен, а `dev` и незащищенные ветки разрешены",
            "Нечитаемое намерение, уровень или цель",
            "использует тот же предикат и дает тот же ответ, что и хук",
            "без `--command` остается решением разработчика",
            "Повышение уровня остается решением разработчика",
          ],
          "hooks ru",
        );
      }
    }
  });

  test("configuration reference documents require_ci, ci_wait_ms and pr_tool merge calls", () => {
    for (const lang of LANGS) {
      const text = read(`docs/${lang}/git/configuration.md`);
      const rows = text.split("\n").filter((line) => line.startsWith("|"));
      const requireCi = rows.find((line) => line.startsWith("| `require_ci` |"));
      const ciWait = rows.find((line) => line.startsWith("| `ci_wait_ms` |"));
      const prTool = rows.find((line) => line.startsWith("| `pr_tool` |"));
      assert.ok(requireCi !== undefined, `configuration ${lang}: require_ci row`);
      assert.ok(ciWait !== undefined, `configuration ${lang}: ci_wait_ms row`);
      assert.ok(prTool !== undefined, `configuration ${lang}: pr_tool row`);
      hasAll(
        requireCi,
        ["boolean", "`true`", "`pr merge`", "`false`"],
        `configuration ${lang} require_ci`,
      );
      hasAll(
        ciWait,
        [lang === "en" ? "positive integer" : "положительное целое", "`1800000`", "`pr merge`", "10"],
        `configuration ${lang} ci_wait_ms`,
      );
      hasAll(
        prTool,
        [
          "`publish --confirm`",
          "`pr merge --confirm`",
          "`pr merge <number> --merge --match-head-commit <sha>`",
          "`mr merge <iid> --sha <sha> --yes`",
        ],
        `configuration ${lang} pr_tool`,
      );
      hasAll(
        text,
        [
          "`merge_request.require_ci`",
          "`merge_request.ci_wait_ms`",
          "`require_ci`",
          "`ci_wait_ms`",
          "`body_required`",
          "boolean",
        ],
        `configuration ${lang}`,
      );
      if (lang === "en") {
        hasAll(text, ["`name_max_length` and `merge_request.ci_wait_ms` positive integers", "`body_required` and `merge_request.require_ci` booleans"], "configuration en");
      } else {
        hasAll(text, ["`name_max_length` и `merge_request.ci_wait_ms`", "`body_required` и `merge_request.require_ci`"], "configuration ru");
      }
    }
  });

  test("human interface documents push-mr delegation, parity and worker-role refusal", () => {
    for (const lang of LANGS) {
      const text = read(`docs/${lang}/execution/human-interface.md`);
      const rows = text.split("\n").filter((line) => line.startsWith("|"));
      assert.ok(
        rows.some((line) => line.startsWith("| `autonomous` | coordinator | coordinator | coordinator | coordinator | human | human | human |")),
        `human-interface ${lang}: autonomous matrix row`,
      );
      const pushRow = rows.find((line) => line.startsWith("| `push-mr` |"));
      assert.ok(pushRow !== undefined, `human-interface ${lang}: push-mr kind row`);
      hasAll(pushRow, [lang === "en" ? "merge of an intent MR/PR" : "слияние MR/PR намерения"], `push-mr row ${lang}`);
      hasAll(
        text,
        [
          "`push-mr`",
          "`aidlc-git publish --intent <id> --confirm`",
          "`aidlc-git pr merge --intent <id> --confirm`",
          "`target_branch`",
          "`memory-bank/git.yaml`",
          "`main`",
          "`git push`",
          "`gh pr create`",
          "`gh pr merge`",
          "`glab mr create`",
          "`glab mr merge`",
          "`agentId`",
          "`AIDLC_ROLE`",
          "`--intent`",
          "`aidlc-run decide-allowed --kind push-mr --intent <intent-id> --command \"<command line>\"`",
          "`--kind push-mr`",
          "`--command`",
          "`ask-human`",
          "`publish --confirm`",
          "`pr merge --confirm`",
          "`3`",
        ],
        `human-interface ${lang}`,
      );
      if (lang === "en") {
        hasAll(
          text,
          [
            "at `autonomous` only the delivery of an intent is delegated",
            "not protected, or is `target_branch`",
            "`main` is denied",
            "uses the same predicate as the hook and returns `allow` only",
            "stays `ask-human` at every level",
            "refuses `publish --confirm`",
            "before any git or `pr_tool` call and before any file write",
            "the dry runs without `--confirm` stay available",
            "share one process identity",
            "enforced by the hook only",
            "exits `3` under a worker",
          ],
          "human-interface en",
        );
      } else {
        hasAll(
          text,
          [
            "на уровне `autonomous` делегируется только доставка намерения",
            "не являющейся защищенной, либо равной `target_branch`",
            "`main` запрещен",
            "использует тот же предикат, что и хук, и возвращает `allow` только",
            "остается `ask-human` на любом уровне",
            "отказывает в `publish --confirm`",
            "до любого вызова git или `pr_tool` и до любой записи файла",
            "пробные запуски без `--confirm` остаются доступны",
            "разделяют одну идентичность процесса",
            "обеспечиваются только хуком",
            "завершается с кодом `3` у рабочего",
          ],
          "human-interface ru",
        );
      }
    }
  });

  test("execution guide section 4.4 describes both delivery branches and the example refers to it", () => {
    for (const lang of LANGS) {
      const text = read(`docs/${lang}/execution/guide.md`);
      const model = parseMarkdown(text);
      const section = model.sections.find((item) => item.level === 3 && item.title.startsWith("4.4 "));
      assert.ok(section !== undefined, `guide ${lang}: section 4.4`);
      const body = squash(section.lines.join("\n"));
      hasAll(
        body,
        [
          "`aidlc-run autonomy get --intent <intent-id>`",
          "`aidlc-git intent finish`",
          "`aidlc-git publish --intent <intent-id> --confirm`",
          "`aidlc-git pr merge --intent <intent-id> --confirm`",
          "`autonomous`",
          "`main`",
          "`target_branch`",
          "release",
          "hotfix",
          "!",
        ],
        `guide ${lang} 4.4`,
      );
      if (lang === "en") {
        hasAll(
          body,
          [
            "coordinator delivers the intent according to the level",
            "the coordinator runs `aidlc-git publish --intent <intent-id> --confirm` and then",
            "allowed target (not a protected branch other than `target_branch`; `main` is denied) and from the main session",
            "On any failure",
            "passes the failure report to the developer and ends the intent flow",
            "it does not retry with other flags, force-push, rebase, close or edit the MR/PR, and the MR/PR stays open",
            "below `autonomous` (`supervised` or `assisted`): the coordinator prints both commands for the developer and runs neither",
            "The construction agent uses the same two branches",
          ],
          "guide en 4.4",
        );
        assert.match(squash(text), /as described in section 4\.4/);
      } else {
        hasAll(
          body,
          [
            "координатор доставляет намерение по уровню",
            "координатор выполняет `aidlc-git publish --intent <intent-id> --confirm`, затем",
            "допустимой целевой ветки (не защищенной, кроме `target_branch`; цели в `main` запрещены) и из основной сессии",
            "При любом сбое",
            "передает отчет о сбое разработчику и завершает поток намерения",
            "не повторяет попытку с другими флагами, не делает force-push, rebase, не закрывает и не редактирует MR/PR",
            "MR/PR остается открытым",
            "ниже `autonomous` (`supervised` или `assisted`): координатор выводит обе команды для разработчика и не выполняет ни одну",
            "Агент конструирования использует те же две ветки",
          ],
          "guide ru 4.4",
        );
        assert.match(squash(text), /как описано в разделе 4\.4/);
      }
    }
  });

  test("guards index has the autonomous delivery row and accepted-limit note", () => {
    for (const lang of LANGS) {
      const text = read(`docs/${lang}/guards.md`);
      const label = lang === "en" ? "Autonomous delivery" : "Автономная доставка";
      const row = text.split("\n").find((line) => line.startsWith(`| ${label} |`));
      assert.ok(row !== undefined, `guards ${lang}: delivery row`);
      hasAll(
        row,
        [
          "`aidlc-git publish --intent <id> --confirm`",
          "`aidlc-git pr merge --intent <id> --confirm`",
          "`autonomous`",
          "`--match-head-commit`",
          "`pr merge`",
          "`main`",
          "(git/hooks.md), " + (lang === "en" ? "section 3" : "раздел 3"),
          "(git/cli.md), " + (lang === "en" ? "section 3.12" : "раздел 3.12"),
          "(git/workflow.md), " + (lang === "en" ? "section 6.8" : "раздел 6.8"),
        ],
        `guards ${lang} row`,
      );
      if (lang === "en") {
        hasAll(text, ["share one process identity", "enforced by the hook"], "guards en");
      } else {
        hasAll(text, ["разделяют одну идентичность процесса", "обеспечиваются хуком"], "guards ru");
      }
    }
  });
});

describe("construction-autonomous-delivery", () => {
  test("construction-agent.md has the Intent delivery section with both branches and stop rules", () => {
    const text = read(".specsmd/aidlc/agents/construction-agent.md");
    assert.ok(text.includes("\n## Intent delivery\n"), "Intent delivery heading");
    const body = sectionBody(text, (item) => item.level === 2 && item.title === "Intent delivery");
    ordered(
      body,
      [
        "aidlc-git intent finish",
        "aidlc-run autonomy get --intent <intent-id>",
        "**Level `autonomous`**: run from the topic worktree `aidlc-git publish --intent <intent-id> --confirm`, then `aidlc-git pr merge --intent <intent-id> --confirm`",
        "**Below `autonomous` (`supervised` or `assisted`)**: print both commands for the developer and run neither",
      ],
      "Intent delivery branches",
    );
    hasAll(
      body,
      [
        "The main session may run only these two commands",
        "not a protected branch other than `target_branch` of `memory-bank/git.yaml`",
        "targets in `main` are refused",
        "Release, hotfix, raw `git push`, `gh pr create`, `gh pr merge`, `glab mr create` and `glab mr merge` stay with the developer at every level",
        "On any failure of `publish` or `pr merge`",
        "stop, pass the failure report of the command to the developer and end the intent flow",
        "Do not retry with other flags, do not force-push, rebase, close or edit the MR/PR",
        "the MR/PR stays open for the developer",
      ],
      "Intent delivery body",
    );
  });

  test("coordinator loop and single-bolt note invoke Intent delivery after the last bolt", () => {
    const text = read(".specsmd/aidlc/agents/construction-agent.md");
    assert.match(squash(text), /10\. \*\*Intent delivery\*\*: after the last bolt is integrated and `aidlc-git intent finish`/);
    hasAll(
      text,
      [
        "At intent level `autonomous` run `aidlc-git publish --intent <intent-id> --confirm`, then `aidlc-git pr merge --intent <intent-id> --confirm`",
        "below `autonomous` print both commands for the developer and run neither",
        "When this bolt is the last bolt of its intent, after integration and `aidlc-git intent finish` deliver the intent as described in \"Intent delivery\"",
      ],
      "construction-agent.md flow",
    );
  });

  test("bolt-start.md has the qualified rule and refers to Intent delivery", () => {
    const text = read(".specsmd/aidlc/skills/construction/bolt-start.md");
    hasAll(
      text,
      [
        "Push, MR/PR creation and merge stay with the developer at every level except the delivery of an intent at level `autonomous`",
        "`aidlc-git publish --intent <id> --confirm`",
        "`aidlc-git pr merge --intent <id> --confirm`",
        "from the main session for an allowed target are delegated",
        "see \"Intent delivery\" of `.specsmd/aidlc/agents/construction-agent.md`",
      ],
      "bolt-start.md",
    );
    for (const pattern of FORBIDDEN_OLD) {
      assert.doesNotMatch(text, pattern);
    }
  });
});

describe("no old unconditional human-only statements", () => {
  const files = [
    ...LANGS.flatMap((lang) => DOCS.map((doc) => doc.path(lang))),
    "CLAUDE.md",
    "memory-bank/autonomy.yaml",
    ".specsmd/aidlc/agents/construction-agent.md",
    ".specsmd/aidlc/skills/construction/bolt-start.md",
  ];
  for (const file of [...new Set(files)]) {
    test(file, () => {
      const text = read(file);
      for (const pattern of FORBIDDEN_OLD) {
        assert.doesNotMatch(text, pattern, `${file} matches ${pattern}`);
      }
    });
  }
});

describe("patch manifest and upstream sync", () => {
  const targetFiles = [
    ".specsmd/aidlc/agents/construction-agent.md",
    ".specsmd/aidlc/skills/construction/bolt-start.md",
  ];

  test("UPSTREAM.yaml records autonomous-delivery with hashes matching the working files", () => {
    const manifest = parseYaml(read("third_party/specsmd/UPSTREAM.yaml"));
    assert.ok(Array.isArray(manifest.patches), "patches list");
    const entry = manifest.patches.find((item) => item.id === "autonomous-delivery");
    assert.ok(entry !== undefined, "autonomous-delivery patch entry");
    assert.equal(entry.file, "third_party/specsmd/patches/autonomous-delivery.patch");
    assert.ok(existsSync(join(ROOT, entry.file)), "patch file exists");
    assert.deepEqual([...entry.targets].sort(), [...targetFiles].sort());
    assert.equal(entry.upstreamable, false);
    for (const file of targetFiles) {
      assert.match(entry.base_sha256[file], /^[0-9a-f]{64}$/, `base hash of ${file}`);
      assert.match(entry.result_sha256[file], /^[0-9a-f]{64}$/, `result hash of ${file}`);
      const actual = createHash("sha256").update(readFileSync(join(ROOT, file))).digest("hex");
      assert.equal(actual, entry.result_sha256[file], `result hash of ${file}`);
    }
    const patch = read(entry.file);
    for (const file of targetFiles) {
      assert.ok(patch.includes(`diff --git a/${file} b/${file}`), `patch diff for ${file}`);
    }
    assert.match(patch, /aidlc-git publish --intent <intent-id> --confirm/);
    assert.match(patch, /aidlc-git pr merge --intent <intent-id> --confirm/);
  });

  test("aidlc-sync verify reports drift 0 and the autonomous-delivery patch ok", () => {
    const result = spawnSync(SYNC, ["verify"], { cwd: ROOT, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(result.stdout, /patch autonomous-delivery: ok/);
    assert.match(result.stdout, /drift: 0/);
    assert.match(result.stdout, /result: OK/);
  });
});

describe("visible artifacts: no attribution wording in added lines", () => {
  test("added lines of docs/ and README files match no commit forbidden pattern", () => {
    const gitConfig = parseYaml(read("memory-bank/git.yaml"));
    const patterns = gitConfig.commit.forbidden_patterns.map((pattern) => new RegExp(pattern));
    const boltText = read("memory-bank/bolts/delivery-docs-guide-3bf017c1/bolt.md");
    const bolt = parseYaml(/^---\n([\s\S]*?)\n---/.exec(boltText)[1]);
    const base = bolt.git.base_commit;
    const diff = execFileSync("git", ["diff", "--unified=0", base, "--", "docs", "README.md", "README.ru.md"], {
      cwd: ROOT,
      encoding: "utf8",
    });
    const added = diff
      .split("\n")
      .filter((line) => line.startsWith("+") && !line.startsWith("+++"))
      .map((line) => line.slice(1));
    assert.ok(added.length > 20, "expected added documentation lines");
    for (const line of added) {
      for (const pattern of patterns) {
        assert.doesNotMatch(line, pattern, `added line matches ${pattern}: ${line}`);
      }
    }
  });
});
