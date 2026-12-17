import { cpSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runCli } from "../../shared/cli.js";
import { createGateCli } from "./gate-cli.js";
import { cleanupTempDirs, makeTempDir } from "../../shared/test-helpers.js";
import {
  buildPermissionProfile,
  completionCommand,
} from "../../run/profile.js";
import { bashRuleMatches } from "../../hook/worker-profile.js";
import { BOLT, Project } from "./test-helpers.js";

afterEach(cleanupTempDirs);

describe("complete check completion hint", () => {
  it.each(["topic", "bolt-worktree"])(
    "returns the permitted coordinator command from %s",
    async (location) => {
      const project = new Project();
      await project.toVerifying();
      project.writeAllRoles(1);
      await project.must("ingest", "--bolt", BOLT, "--round", "1");
      await project.must("tally", "--bolt", BOLT, "--round", "1");
      await project.must("decide", "--bolt", BOLT);
      await project.must(
        "checkpoint",
        "--bolt",
        BOLT,
        "--name",
        "report",
        "--approved-by",
        "reviewer",
      );
      let run;
      if (location === "topic")
        run = await project.run("complete-check", "--bolt", BOLT);
      else {
        const worktree = join(makeTempDir("completion-worktree-"), "bolt");
        project.git("worktree", "add", "-q", "-b", `bolt/${BOLT}`, worktree);
        for (const entry of readdirSync(project.root)) {
          if (entry !== ".git")
            cpSync(join(project.root, entry), join(worktree, entry), {
              recursive: true,
            });
        }
        let stdout = "",
          stderr = "";
        const code = await runCli(
          createGateCli({ now: project.clock }),
          ["complete-check", "--bolt", BOLT, "--json"],
          {
            cwd: worktree,
            env: { AIDLC_COORDINATOR_ROOT: project.root },
            stdout: (text) => {
              stdout += text;
            },
            stderr: (text) => {
              stderr += text;
            },
          },
        );
        run = {
          code,
          stderr,
          json: JSON.parse(stdout.trim().split("\n").at(-1) ?? "{}") as Record<
            string,
            unknown
          >,
        };
      }
      expect(run.code).toBe(0);
      const expected = completionCommand(project.root, BOLT);
      expect(run.json["next"]).toBe(expected);
      const profile = await buildPermissionProfile({
        root: project.root,
        bolt: BOLT,
        intent: "demo-1a2b3c4d",
        unit: "core",
        type: "tdd-verified-construction-bolt",
        worktree: `${project.root}/worktree`,
        ownedPaths: ["src/**"],
      });
      expect(
        profile.permissions.allow.some((rule) =>
          bashRuleMatches(rule, expected, "allow"),
        ),
      ).toBe(true);
    },
  );
});
