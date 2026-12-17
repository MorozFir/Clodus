// EN: Scan of the materialized `.specsmd/aidlc/` flow for ordinal id examples and the `aidlc-sync verify` check.
// RU: Сканирование материализованного потока `.specsmd/aidlc/` на порядковые примеры id и проверка `aidlc-sync verify`.
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, test } from "vitest";
import { REPOSITORY_ROOT } from "../src/shared/test-helpers.js";

const FLOW_DIR = join(REPOSITORY_ROOT, ".specsmd", "aidlc");

// EN: Stage artifact names are stage order, not ids; they are removed before the scan.
// RU: Имена артефактов стадий задают порядок стадий, а не id; они удаляются перед сканированием.
const STAGE_NAMES = [/\b(?:ddd|vc)-\d{2}-[\w.-]*/g, /\badr-\d{3}-[\w.-]*/g];

const ORDINAL_PATTERNS = [
  /\b\d{3}-\{/,
  /\b0\d\d-[a-z]/,
  /\b\d{3}-</,
  /\{NNN\}/,
  /\{UUU\}/,
  /\{SSS\}/,
  /\{BBB\}/,
];

function findOrdinalExamples(text: string): string[] {
  const hits: string[] = [];
  text.split("\n").forEach((rawLine, index) => {
    let line = rawLine;
    for (const stage of STAGE_NAMES) {
      line = line.replace(stage, "");
    }
    for (const pattern of ORDINAL_PATTERNS) {
      if (pattern.test(line)) {
        hits.push(`${String(index + 1)}: ${rawLine.trim()}`);
        break;
      }
    }
  });
  return hits;
}

function listFiles(dir: string): string[] {
  const files: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      files.push(...listFiles(full));
    } else {
      files.push(full);
    }
  }
  return files;
}

describe("vendored ordinal id cleanup", () => {
  test("scans every file of .specsmd/aidlc/ for ordinal id patterns and finds none", () => {
    const files = listFiles(FLOW_DIR);
    expect(files.length).toBeGreaterThan(20);
    const report: string[] = [];
    for (const file of files) {
      const hits = findOrdinalExamples(readFileSync(file, "utf8"));
      for (const hit of hits) {
        report.push(`${relative(REPOSITORY_ROOT, file)}:${hit}`);
      }
    }
    expect(report).toEqual([]);
  });

  test("patch ordinal-ids-cleanup is listed in UPSTREAM.yaml and aidlc-sync verify exits 0", () => {
    const upstream = readFileSync(
      join(REPOSITORY_ROOT, "third_party", "specsmd", "UPSTREAM.yaml"),
      "utf8",
    );
    expect(upstream).toMatch(/^\s*-\s+id:\s+ordinal-ids-cleanup\s*$/m);
    const result = spawnSync(
      join(REPOSITORY_ROOT, "integrations", "specsmd", "bin", "aidlc-sync"),
      ["verify"],
      { cwd: REPOSITORY_ROOT, encoding: "utf8" },
    );
    expect(result.stderr + result.stdout).not.toMatch(/mismatch|differs/i);
    expect(result.status).toBe(0);
  });
});

// EN: Regression tests of the scanner itself (they pass before the change).
// RU: Регрессионные тесты самого сканера (проходят до изменения).
describe("ordinal scanner regression", () => {
  test("stage artifact names are not reported", () => {
    const text = [
      "ddd-01-domain-model.md",
      "`vc-02-test-plan.md` and ddd-03-test-report.md",
      "memory-bank/standards/adr-001-choice.md",
    ].join("\n");
    expect(findOrdinalExamples(text)).toEqual([]);
  });

  test("ordinal id examples are reported", () => {
    const text = ["001-{unit}", "bolt 016-name", "{NNN}-x", "001-<slug>"].join(
      "\n",
    );
    expect(findOrdinalExamples(text)).toHaveLength(4);
  });
});
