import { mkdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, makeRepo } from "../shared/test-helpers.js";
import { checkLocalSettingsAdd } from "./local-settings-rule.js";

afterEach(cleanupTempDirs);

// EN: Builds a repository with the memory-bank directory and evaluates the command from a directory under the root.
// RU: Создает репозиторий с каталогом memory-bank и проверяет команду из каталога внутри корня.
function kind(command: string, cwdRelative = ""): string {
  const root = realpathSync(makeRepo({ "src/x.ts": "x\n" }));
  mkdirSync(join(root, "memory-bank"), { recursive: true });
  return checkLocalSettingsAdd(command, {
    root,
    cwd: join(root, cwdRelative),
  }).kind;
}

describe("local settings guard findings: git pathspec globs", () => {
  it("denies the forced add git add -f '*.yaml' from the root", () => {
    expect(kind("git add -f '*.yaml'")).toBe("deny");
  });

  it("denies the forced add git add -f '*' from the root", () => {
    expect(kind("git add -f '*'")).toBe("deny");
  });

  it("denies the forced add git add -f 'memory*' from the root", () => {
    expect(kind("git add -f 'memory*'")).toBe("deny");
  });

  it("denies the forced add git add -f '*local*' from the root", () => {
    expect(kind("git add -f '*local*'")).toBe("deny");
  });

  it("denies the forced add git add -f 'memory-bank/*' from the root", () => {
    expect(kind("git add -f 'memory-bank/*'")).toBe("deny");
  });

  it("denies the forced add git add -f '*local.yaml' from the root", () => {
    expect(kind("git add -f '*local.yaml'")).toBe("deny");
  });

  it("denies the forced add git add --force '*.yaml' from the root", () => {
    expect(kind("git add --force '*.yaml'")).toBe("deny");
  });

  it("denies a forced pathspec glob from a subdirectory that reaches the file", () => {
    expect(kind("git add -f '../memory-bank/*'", "src")).toBe("deny");
  });

  it("allows the unrelated forced add git add -f 'src/*.ts'", () => {
    expect(kind("git add -f 'src/*.ts'")).toBe("allow");
  });

  it("allows the unrelated forced add git add -f src/x.ts", () => {
    expect(kind("git add -f src/x.ts")).toBe("allow");
  });

  it("allows the unrelated forced add git add -f 'src/*'", () => {
    expect(kind("git add -f 'src/*'")).toBe("allow");
  });
});

describe("local settings guard findings: working directory tracking", () => {
  it("denies (cd src && ls) && git add -f memory-bank/model-selection.local.yaml", () => {
    expect(
      kind(
        "(cd src && ls) && git add -f memory-bank/model-selection.local.yaml",
      ),
    ).toBe("deny");
  });

  it("denies (cd src); git add -f memory-bank/model-selection.local.yaml", () => {
    expect(
      kind("(cd src); git add -f memory-bank/model-selection.local.yaml"),
    ).toBe("deny");
  });

  it("denies pushd memory-bank && git add -f model-selection.local.yaml", () => {
    expect(
      kind("pushd memory-bank && git add -f model-selection.local.yaml"),
    ).toBe("deny");
  });

  it("denies cd -P memory-bank && git add -f model-selection.local.yaml", () => {
    expect(
      kind("cd -P memory-bank && git add -f model-selection.local.yaml"),
    ).toBe("deny");
  });

  it("denies cd -- memory-bank && git add -f model-selection.local.yaml", () => {
    expect(
      kind("cd -- memory-bank && git add -f model-selection.local.yaml"),
    ).toBe("deny");
  });

  it("denies cd -L memory-bank && git add -f model-selection.local.yaml", () => {
    expect(
      kind("cd -L memory-bank && git add -f model-selection.local.yaml"),
    ).toBe("deny");
  });

  it("treats the cwd as unknown after cd with an option and denies a forced add that could cover the file", () => {
    expect(kind("cd -P src && git add -f ../memory-bank")).toBe("deny");
  });

  it("treats the cwd as unknown after pushd and denies a forced add of a parent directory", () => {
    expect(kind("pushd src && git add -f ../memory-bank")).toBe("deny");
  });

  it("keeps the cwd outside a subshell when the forced add targets another path", () => {
    expect(kind("(cd src && ls) && git add -f src/x.ts")).toBe("allow");
  });
});

describe("local settings guard findings: pathspec magic", () => {
  it("denies the forced add git add -f ':/' from the root", () => {
    expect(kind("git add -f ':/'")).toBe("deny");
  });

  it("denies the forced add git add -f ':(top)memory-bank/model-selection.local.yaml' from the root", () => {
    expect(
      kind("git add -f ':(top)memory-bank/model-selection.local.yaml'"),
    ).toBe("deny");
  });

  it("denies the forced add git add -f ':/memory-bank' from the root", () => {
    expect(kind("git add -f ':/memory-bank'")).toBe("deny");
  });

  it("denies the forced add git add -f ':(glob)**/*.local.yaml' from the root", () => {
    expect(kind("git add -f ':(glob)**/*.local.yaml'")).toBe("deny");
  });

  it("denies the forced add git add -f ':(literal)memory-bank/model-selection.local.yaml' from the root", () => {
    expect(
      kind("git add -f ':(literal)memory-bank/model-selection.local.yaml'"),
    ).toBe("deny");
  });

  it("denies the forced add git add -f ':(top)memory-bank' from the root", () => {
    expect(kind("git add -f ':(top)memory-bank'")).toBe("deny");
  });

  it("denies a top-anchored pathspec from a subdirectory", () => {
    expect(kind("git add -f ':/memory-bank'", "src")).toBe("deny");
  });

  it("allows a forced add of another path spelled with literal magic", () => {
    expect(kind("git add -f ':(literal)src/x.ts'")).toBe("allow");
  });
});

describe("local settings guard findings: option aliases and abbreviations", () => {
  it("denies git add -f --no-ignore-removal", () => {
    expect(kind("git add -f --no-ignore-removal")).toBe("deny");
  });

  it("denies git add --forc memory-bank", () => {
    expect(kind("git add --forc memory-bank")).toBe("deny");
  });

  it("denies git add --for .", () => {
    expect(kind("git add --for .")).toBe("deny");
  });

  it("denies git add -f --al", () => {
    expect(kind("git add -f --al")).toBe("deny");
  });

  it("denies git add --forc --al", () => {
    expect(kind("git add --forc --al")).toBe("deny");
  });

  it("denies git add -f --pathspec-from-file=/tmp/p", () => {
    expect(kind("git add -f --pathspec-from-file=/tmp/p")).toBe("deny");
  });

  it("denies git add -f --pathspec-from-file /tmp/p", () => {
    expect(kind("git add -f --pathspec-from-file /tmp/p")).toBe("deny");
  });

  it("denies git add --forc --pathspec-from-file=/tmp/p", () => {
    expect(kind("git add --forc --pathspec-from-file=/tmp/p")).toBe("deny");
  });

  it("allows the unrelated add git add -f --verbose src/x.ts", () => {
    expect(kind("git add -f --verbose src/x.ts")).toBe("allow");
  });

  it("allows the unrelated add git add --dry-run src/x.ts", () => {
    expect(kind("git add --dry-run src/x.ts")).toBe("allow");
  });

  it("allows the unrelated add git add -f --intent-to-add src/x.ts", () => {
    expect(kind("git add -f --intent-to-add src/x.ts")).toBe("allow");
  });
});
