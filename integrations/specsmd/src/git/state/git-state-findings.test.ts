// EN: Repro test of the review finding f-2ee1a8f3788c: the git block writer must not follow a symlinked
// EN: `requirements.md` or `bolt.md`.
// RU: Тест-воспроизведение замечания ревью f-2ee1a8f3788c: запись блока git не должна следовать по символической
// RU: ссылке `requirements.md` или `bolt.md`.
import { lstatSync, mkdirSync, readFileSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import { writeGitBlock } from "./git-state.js";

afterEach(cleanupTempDirs);

const SECRET = "---\nid: secret\n---\n\nTOKEN=abc\n";

async function outcomeOf(file: string): Promise<unknown> {
  return writeGitBlock(file, { provider: "git" }).then(
    () => "resolved",
    (error: unknown) => error,
  );
}

function exitCodeOf(outcome: unknown): unknown {
  return (outcome as { exitCode?: unknown }).exitCode;
}

function linked(name: string, target: (dir: string) => string) {
  const dir = makeTempDir("aidlc-gitblock-");
  writeFiles(dir, { secret: SECRET });
  mkdirSync(join(dir, "wt"));
  const file = join(dir, "wt", name);
  symlinkSync(target(dir), file);
  return { dir, file };
}

describe("writeGitBlock with a symlinked file", () => {
  async function refusesRelativeLink(name: string): Promise<void> {
    const { dir, file } = linked(name, () => "../secret");
    const outcome = await outcomeOf(file);
    expect(outcome).not.toBe("resolved");
    expect(exitCodeOf(outcome)).toBe(3);
    expect(readFileSync(join(dir, "secret"), "utf8")).toBe(SECRET);
    expect(lstatSync(file).isSymbolicLink()).toBe(true);
  }

  it("f-2ee1a8f3788c a link named requirements.md to a file outside is refused with exit 3 and the target keeps its bytes", async () => {
    await refusesRelativeLink("requirements.md");
  });

  it("f-2ee1a8f3788c a link named bolt.md to a file outside is refused with exit 3 and the target keeps its bytes", async () => {
    await refusesRelativeLink("bolt.md");
  });

  it("f-2ee1a8f3788c an absolute link to a file outside is refused with exit 3 and the target keeps its bytes", async () => {
    const { dir, file } = linked("requirements.md", (base) =>
      join(base, "secret"),
    );
    const outcome = await outcomeOf(file);
    expect(outcome).not.toBe("resolved");
    expect(exitCodeOf(outcome)).toBe(3);
    expect(readFileSync(join(dir, "secret"), "utf8")).toBe(SECRET);
    expect(lstatSync(file).isSymbolicLink()).toBe(true);
  });

  it("f-2ee1a8f3788c a dangling link is refused with exit 3 and nothing is created at its target", async () => {
    const { dir, file } = linked("bolt.md", () => "../absent");
    const outcome = await outcomeOf(file);
    expect(outcome).not.toBe("resolved");
    expect(exitCodeOf(outcome)).toBe(3);
    expect(lstatSync(file).isSymbolicLink()).toBe(true);
    expect(() => lstatSync(join(dir, "absent"))).toThrow();
  });
});
