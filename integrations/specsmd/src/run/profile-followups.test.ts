import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { bashRuleMatches } from "../hook/worker-profile.js";
import {
  REPOSITORY_ROOT,
  cleanupTempDirs,
  makeTempDir,
} from "../shared/test-helpers.js";
import { buildPermissionProfile, completionCommand } from "./profile.js";

afterEach(cleanupTempDirs);
const bolt = "core-completion-1a2b3c4d";
const scriptPath = ".specsmd/aidlc/scripts/bolt-complete.cjs";

describe("completion command literal paths", () => {
  it.each([
    "topic with spaces",
    "topic'quoted",
    "topic$(printf injected)",
    "topic;printf injected",
    'topic"quoted',
  ])(
    "executes literal coordinator path %s with matching permission",
    async (name) => {
      const root = join(makeTempDir("completion-literal-"), name);
      const script = join(root, scriptPath);
      mkdirSync(dirname(script), { recursive: true });
      writeFileSync(
        script,
        "process.stdout.write(JSON.stringify({file:__filename,args:process.argv.slice(2)}));\n",
      );
      const command = completionCommand(root, bolt);
      const profile = await buildPermissionProfile({
        root,
        bolt,
        intent: "demo-1a2b3c4d",
        unit: "core",
        type: "tdd-verified-construction-bolt",
        worktree: join(root, "worktree"),
        ownedPaths: ["src/**"],
      });
      expect(
        profile.permissions.allow.some((rule) =>
          bashRuleMatches(rule, command, "allow"),
        ),
      ).toBe(true);
      const result = spawnSync("/bin/sh", ["-c", command], {
        encoding: "utf8",
      });
      expect(result.status, result.stderr).toBe(0);
      expect(result.stdout).toBe(
        JSON.stringify({ file: script, args: [bolt] }),
      );
    },
  );
  it("property keeps generated shell metacharacters literal", () => {
    const checked = fc.check(
      fc.property(
        fc.array(fc.constantFrom("a", " ", "'", '"', "$", ";", "(", ")"), {
          minLength: 1,
          maxLength: 12,
        }),
        (chars) => {
          const root = join(
            makeTempDir("completion-property-"),
            `topic ${chars.join("")}`,
          );
          const script = join(root, scriptPath);
          mkdirSync(dirname(script), { recursive: true });
          writeFileSync(
            script,
            "process.stdout.write(JSON.stringify(process.argv.slice(2)));\n",
          );
          const command = completionCommand(root, bolt);
          const result = spawnSync("/bin/sh", ["-c", command], {
            encoding: "utf8",
          });
          expect(result.status, result.stderr).toBe(0);
          expect(result.stdout).toBe(JSON.stringify([bolt]));
        },
      ),
      { numRuns: 12, seed: 64321 },
    );
    expect(checked.failed, String(checked.errorInstance)).toBe(false);
  });
  it("preserves plain path compatibility", () => {
    expect(completionCommand("/work/topic", bolt)).toBe(
      `node /work/topic/${scriptPath} ${bolt}`,
    );
  });
});

describe("completion template guidance", () => {
  it("uses the permitted coordinator completion command instead of a relative script", () => {
    const text = readFileSync(
      join(
        REPOSITORY_ROOT,
        ".specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md",
      ),
      "utf8",
    );
    const stage = text.slice(
      text.indexOf("### Stage 5:"),
      text.indexOf("## State Tracking"),
    );
    expect(stage).not.toContain(
      "`node .specsmd/aidlc/scripts/bolt-complete.cjs",
    );
    expect(stage).toMatch(
      /absolute|completion command.*brief|coordinator.*root/i,
    );
  });
});
