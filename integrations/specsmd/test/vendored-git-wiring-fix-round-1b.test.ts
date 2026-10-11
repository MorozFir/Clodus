// EN: Repro of the round 1 findings on the text of the materialized skills (call contexts, skip branches, replacement semantics).
// RU: Воспроизведение находок раунда 1 по тексту материализованных навыков (контекст вызовов, ветки пропуска, семантика замены).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { REPOSITORY_ROOT } from "../src/shared/test-helpers.js";

const SKILLS = join(REPOSITORY_ROOT, ".specsmd", "aidlc", "skills");

function readSkill(relative: string): string {
  return readFileSync(join(SKILLS, relative), "utf8").replace(
    /\\\r?\n\s*/g,
    " ",
  );
}

// EN: Text between two markers; empty when the start marker is absent.
// RU: Текст между двумя маркерами; пусто, когда начальный маркер отсутствует.
function between(text: string, start: string, end: string): string {
  const from = text.indexOf(start);
  if (from < 0) {
    return "";
  }
  const to = text.indexOf(end, from + start.length);
  return to < 0 ? text.slice(from) : text.slice(from, to);
}

// EN: Text around the first occurrence of a call: a window before and after it.
// RU: Текст вокруг первого вхождения вызова: окно до и после него.
function around(text: string, call: string): string {
  const at = text.indexOf(call);
  if (at < 0) {
    return "";
  }
  return text.slice(Math.max(0, at - 900), at + call.length + 400);
}

const NO_GIT_BLOCK = /without a `?git:`? block/i;

describe("round 1 findings on the text of the skills", () => {
  test("f-61f8c3ab31ca review runs integrate from the topic worktree recorded in requirements.md", () => {
    const text = readSkill("inception/review.md");
    const step = between(
      text,
      "2. Merge the inception branch",
      "If the user chooses option 3",
    );
    expect(step.length, "merge step").toBeGreaterThan(0);
    expect(step).toMatch(/topic_worktree/);
    expect(step).toMatch(/from the topic worktree/i);
    expect(step).toMatch(/not the inception worktree/i);
  });

  test("f-758a5306fc8e bolt-start step 9 skips aidlc-git commit for a bolt without a git block", () => {
    const text = readSkill("construction/bolt-start.md");
    const step9 = between(text, "### 9. ", "### 10. ");
    expect(step9.length, "step 9").toBeGreaterThan(0);
    expect(step9).toMatch(NO_GIT_BLOCK);
    expect(step9).toMatch(/skip[^.\n]*aidlc-git commit/i);
  });

  test("f-758a5306fc8e inception commit steps skip aidlc-git commit for an intent without a git block", () => {
    const call =
      'aidlc-git commit --intent <intent-id> --stage inception --summary "<summary>"';
    for (const file of [
      "inception/requirements.md",
      "inception/units.md",
      "inception/story-create.md",
      "inception/bolt-plan.md",
      "inception/review.md",
    ]) {
      const window = around(readSkill(file), call);
      expect(window.length, `${file}: commit call`).toBeGreaterThan(0);
      expect(window, file).toMatch(NO_GIT_BLOCK);
      expect(window, file).toMatch(/skip[^.\n]*aidlc-git commit/i);
    }
  });

  test("f-962fe48e5358 project-init says a repeated commit-type or forbidden-pattern option replaces the whole default list", () => {
    const text = readSkill("master/project-init.md");
    const step = between(text, "### 7. Commit rules", "## Facilitation");
    expect(step.length, "commit rules step").toBeGreaterThan(0);
    const sentences = step
      .split(/(?<=[.:])\s+|\n/)
      .filter((sentence) => /replace/i.test(sentence));
    const statement = sentences.join(" ");
    expect(statement).toContain("--commit-type");
    expect(statement).toContain("--forbidden-pattern");
    expect(statement).toMatch(/default/i);
  });

  test("f-9a64e1265e2a build describes release finish as tag and MR/PR files without a merge", () => {
    const text = readSkill("operations/build.md");
    expect(text).not.toMatch(/merge, tag and MR\/PR rules are applied/i);
    const at = text.indexOf("aidlc-git release finish");
    expect(at, "release finish call").toBeGreaterThanOrEqual(0);
    const window = text.slice(Math.max(0, at - 500), at + 700);
    expect(window).toMatch(/tag/i);
    expect(window).toMatch(/MR\/PR files/i);
    expect(window).toMatch(/(does not|doesn't|not) merge/i);
  });

  test("f-a9e84869e47d review skips the commit step when the intent directory has nothing to commit", () => {
    const text = readSkill("inception/review.md");
    const step = between(text, "1. Commit the final state", "2. Merge the");
    expect(step.length, "commit step").toBeGreaterThan(0);
    expect(step).toMatch(/skip[^.\n]*commit/i);
    expect(step).toMatch(/porcelain|nothing to commit|no changes/i);
    expect(step).toMatch(/continue[^.\n]*integrate/i);
  });

  test("f-28143bc2e40a f-bb2cc428cc01 bolt-start step 10 runs the commit in the bolt worktree and integrate in the recorded topic worktree", () => {
    const text = readSkill("construction/bolt-start.md");
    const step10 = between(text, "### 10. ", "## Update Construction Log");
    expect(step10.length, "step 10").toBeGreaterThan(0);
    expect(step10).toMatch(/git\.topic_worktree/);
    expect(step10).toMatch(/requirements\.md/);
    expect(step10).toMatch(/bolt worktree/i);
    expect(step10).toMatch(/integrate[^.\n]*topic worktree/i);
  });
});
