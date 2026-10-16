import { spawnSync } from "node:child_process";
import { mkdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitTestEnv,
  makeRepo,
} from "../shared/test-helpers.js";
import {
  LOCAL_SETTINGS_PATH,
  checkLocalSettingsAdd,
} from "./local-settings-rule.js";

afterEach(cleanupTempDirs);

const FILE = "memory-bank/model-selection.local.yaml";

function repo(): string {
  const root = realpathSync(makeRepo({ "src/x.ts": "x\n" }));
  mkdirSync(join(root, "memory-bank"), { recursive: true });
  return root;
}

function evaluate(
  command: string,
  cwdRelative = "",
): { kind: string; reason?: string } {
  const root = repo();
  const decision = checkLocalSettingsAdd(command, {
    root,
    cwd: join(root, cwdRelative),
  });
  return decision.kind === "deny"
    ? { kind: "deny", reason: decision.reason }
    : { kind: "allow" };
}

describe("local settings commit guard", () => {
  it("path constant names the personal settings file", () => {
    expect(LOCAL_SETTINGS_PATH).toBe(FILE);
  });

  it("personal settings path is git-ignored", () => {
    // EN: The repository root is the first ancestor of this file holding `.gitignore`.
    // RU: Корень репозитория - первый предок этого файла, содержащий `.gitignore`.
    const here = new URL("../../../../", import.meta.url).pathname;
    const result = spawnSync(
      "git",
      ["check-ignore", "--no-index", "-v", FILE],
      { cwd: here, encoding: "utf8", env: gitTestEnv() },
    );
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(FILE);
  });

  it.each([
    ["git add of the file is denied naming it", `git add ${FILE}`],
    ["git add -f of the file is denied naming it", `git add -f ${FILE}`],
    [
      "git add --force of the file is denied naming it",
      `git add --force ${FILE}`,
    ],
    ["git stage of the file is denied naming it", `git stage ${FILE}`],
    [
      "git add of the file with a leading dot segment is denied",
      `git add ./${FILE}`,
    ],
    [
      "git add of the file after other paths is denied",
      `git add src/x.ts ${FILE}`,
    ],
    ["git add with an option terminator is denied", `git add -- ${FILE}`],
    ["git add with a quoted path is denied", `git add "${FILE}"`],
    [
      "git add inside a command chain is denied",
      `echo ready && git add -f ${FILE}`,
    ],
    [
      "git add after global options is denied",
      `git -c core.quotepath=off add ${FILE}`,
    ],
  ])("%s", (_name, command) => {
    const decision = evaluate(command);
    expect(decision.kind).toBe("deny");
    expect(decision.reason).toContain(FILE);
  });

  it("git -C with a directory resolves the operand against it", () => {
    const decision = evaluate(
      "git -C memory-bank add model-selection.local.yaml",
    );
    expect(decision.kind).toBe("deny");
    expect(decision.reason).toContain(FILE);
  });

  it("git add -A is allowed", () => {
    expect(evaluate("git add -A").kind).toBe("allow");
    expect(evaluate("git add --all").kind).toBe("allow");
    expect(evaluate("git add .").kind).toBe("allow");
    expect(evaluate("git add memory-bank").kind).toBe("allow");
  });

  it.each([
    "git add src/x.ts",
    "git add memory-bank/model-selection.yaml",
    "git add memory-bank/model-selection.local.yaml.example",
    "git status",
    "git commit -m 'message'",
    `git check-ignore ${FILE}`,
    `git rm --cached ${FILE}`,
    `cat ${FILE}`,
    "git add -f src/x.ts",
    "ls",
  ])("unrelated command is allowed: %s", (command) => {
    expect(evaluate(command).kind).toBe("allow");
  });

  it("relative path from a subdirectory is denied", () => {
    const direct = evaluate(
      "git add model-selection.local.yaml",
      "memory-bank",
    );
    expect(direct.kind).toBe("deny");
    expect(direct.reason).toContain(FILE);
    const parent = evaluate(
      "git add ../memory-bank/model-selection.local.yaml",
      "src",
    );
    expect(parent.kind).toBe("deny");
    expect(parent.reason).toContain(FILE);
    const dotted = evaluate(
      "git add -f ./model-selection.local.yaml",
      "memory-bank",
    );
    expect(dotted.kind).toBe("deny");
  });

  it("a same-named file in another directory is allowed", () => {
    expect(evaluate("git add model-selection.local.yaml", "src").kind).toBe(
      "allow",
    );
  });

  it.each([
    ["git add -f .", ""],
    ["git add -f -A", ""],
    ["git add --force --all", ""],
    ["git add -f memory-bank", ""],
    ["git add -f 'memory-bank/*.yaml'", ""],
    ["git add -f .", "memory-bank"],
    ["git add -f ..", "memory-bank"],
    ["git add -f -A", "src"],
  ])("git add -f . is denied: %s from %j", (command, cwd) => {
    const decision = evaluate(command, cwd);
    expect(decision.kind).toBe("deny");
    expect(decision.reason).toContain(FILE);
  });

  it("forced add that does not cover the file is allowed", () => {
    expect(evaluate("git add -f .", "src").kind).toBe("allow");
    expect(evaluate("git add -f src").kind).toBe("allow");
  });
});
