// EN: Tests of the usage branch of `aidlc-hook subagent-stop`: the run record of a finished aidlc subagent (subagent-usage-capture).
// RU: Тесты ветки расхода в `aidlc-hook subagent-stop`: запись запуска завершенного субагента aidlc (subagent-usage-capture).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { Project } from "../gate/loop/test-helpers.js";
import { validateRunRecord } from "../models/runs/log.js";
import { STAGE_OF_AGENT_TYPE } from "../models/runs/capture.js";
import {
  CATALOGUE_REL,
  NO_USAGE,
  PROJECT_REL,
  RUNS_BASE,
  boltRunsFile,
  boltRunsRel,
  cleanupTempDirs,
  logObjects,
  transcriptPath,
} from "../models/runs/test-helpers.js";
import { runHook } from "./hook-cli.js";
import { subagentStop } from "./subagent-stop.js";
import {
  AGENT_TYPES,
  BOLT,
  NOW,
  input,
  makeEnv,
  link,
  makeHookRepo,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const base = (relative: string): string =>
  readFileSync(join(RUNS_BASE, relative), "utf8");

const BOLT_MD = `---
id: ${BOLT}
unit: demo-unit
intent: demo-intent
type: tdd-verified-construction-bolt
status: in-progress
models:
  pin: null
---

## Bolt: ${BOLT}
`;

// EN: Files of a project with model configuration and the bolt file of the active bolt.
// RU: Файлы проекта с настройкой моделей и файлом активного болта.
function configFiles(): Record<string, string> {
  return {
    [CATALOGUE_REL]: base(CATALOGUE_REL),
    [PROJECT_REL]: base(PROJECT_REL),
    [`memory-bank/bolts/${BOLT}/bolt.md`]: BOLT_MD,
  };
}

// EN: A repository with one active bolt in an automatic phase.
// RU: Репозиторий с одним активным болтом в автоматической фазе.
function hookRepo(files: Record<string, string> = configFiles()): string {
  return makeHookRepo({ [BOLT]: { phase: "implementing" } }, files);
}

function stopOf(
  root: string,
  agentType: string,
  agentId: string,
  transcript?: string,
) {
  return input({
    event: "SubagentStop",
    cwd: root,
    agentId,
    agentType,
    ...(transcript === undefined ? {} : { agentTranscriptPath: transcript }),
  });
}

describe("usage capture on subagent stop", () => {
  it("stop of an aidlc role sums transcript usage into the bolt log", async () => {
    const root = hookRepo();
    const stdout: string[] = [];
    const stderr: string[] = [];
    const stdin = JSON.stringify({
      session_id: "s-1",
      hook_event_name: "SubagentStop",
      agent_type: "aidlc-implementer",
      agent_id: "a-1",
      cwd: root,
      agent_transcript_path: transcriptPath("usage.jsonl"),
      stop_hook_active: false,
    });
    const code = await runHook(["subagent-stop"], {
      stdin: () => Promise.resolve(stdin),
      stdout: (text) => stdout.push(text),
      stderr: (text) => stderr.push(text),
      now: () => NOW,
    });
    expect(code).toBe(0);
    expect(stdout).toEqual([]);
    expect(stderr).toEqual([]);
    const records = logObjects(boltRunsFile(root, BOLT));
    expect(records).toHaveLength(1);
    const { cost_usd: cost, ...rest } = records[0] ?? {};
    expect(rest).toEqual({
      ts: NOW,
      stage: "verify.implementer",
      bolt: BOLT,
      intent: null,
      client: "client-a",
      executor: "subagent",
      tier: "standard",
      model: "model-b",
      observed_model: "model-b",
      effort: "medium",
      complexity: { level: "medium", source: "defaulted" },
      provenance: {
        tier: "catalogue",
        effort: "tier_effort",
        model: "profile",
      },
      notes: [],
      outcome: "completed",
      gate: null,
      failure: null,
      usage: { input_tokens: 360, output_tokens: 85 },
    });
    expect(cost).toBeCloseTo(0.002355, 9);
    expect(validateRunRecord(records[0]).ok).toBe(true);
  });

  it("maps every aidlc role to its verify stage", async () => {
    expect(STAGE_OF_AGENT_TYPE).toEqual({
      "aidlc-test-author": "verify.test-author",
      "aidlc-implementer": "verify.implementer",
      "aidlc-security-verifier": "verify.security-verifier",
      "aidlc-functional-verifier": "verify.functional-verifier",
      "aidlc-edge-case-auditor": "verify.edge-case-auditor",
      "aidlc-finding-refuter": "verify.finding-refuter",
    });
    const root = hookRepo();
    const types = Object.values(AGENT_TYPES);
    expect(types).toHaveLength(6);
    for (const [index, type] of types.entries()) {
      const result = await subagentStop(
        stopOf(root, type, `a-${String(index)}`, transcriptPath("usage.jsonl")),
        makeEnv(),
      );
      expect(result.kind, type).toBe("allow");
    }
    const records = logObjects(boltRunsFile(root, BOLT));
    expect(records.map((record) => record["stage"])).toEqual(
      types.map((type) => `verify.${type.slice("aidlc-".length)}`),
    );
    for (const record of records) {
      expect(record["executor"]).toBe("subagent");
      expect(record["usage"]).toEqual({ input_tokens: 360, output_tokens: 85 });
    }
  });

  it("records the models seen in the transcript and a mismatch with the assigned model", async () => {
    const root = hookRepo();
    const result = await subagentStop(
      stopOf(
        root,
        AGENT_TYPES.functional,
        "a-1",
        transcriptPath("two-models.jsonl"),
      ),
      makeEnv(),
    );
    expect(result.kind).toBe("allow");
    const [record] = logObjects(boltRunsFile(root, BOLT));
    expect(record).toMatchObject({
      stage: "verify.functional-verifier",
      tier: "deep",
      model: "model-d",
      observed_model: "model-b",
      effort: "high",
      usage: { input_tokens: 60, output_tokens: 6 },
    });
    expect(record?.["notes"]).toEqual(
      expect.arrayContaining([
        "observed models: model-a, model-b",
        "model-mismatch: assigned model-d, observed model-b",
      ]),
    );
    expect(record?.["cost_usd"]).toBeCloseTo(0.00027, 10);
  });

  it("transcript without usage records null usage", async () => {
    const root = hookRepo();
    const result = await subagentStop(
      stopOf(
        root,
        AGENT_TYPES.implementer,
        "a-1",
        transcriptPath("no-usage.jsonl"),
      ),
      makeEnv(),
    );
    expect(result.kind).toBe("allow");
    const records = logObjects(boltRunsFile(root, BOLT));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      stage: "verify.implementer",
      usage: NO_USAGE,
      cost_usd: null,
      outcome: "completed",
    });
    expect(validateRunRecord(records[0]).ok).toBe(true);
  });

  it("missing transcript path records null usage", async () => {
    const root = hookRepo();
    const missing = join(root, "no-such-transcript.jsonl");
    for (const [index, path] of [undefined, missing, root].entries()) {
      const result = await subagentStop(
        stopOf(root, AGENT_TYPES.implementer, `a-${String(index)}`, path),
        makeEnv(),
      );
      expect(result.kind).toBe("allow");
    }
    const records = logObjects(boltRunsFile(root, BOLT));
    expect(records).toHaveLength(3);
    for (const record of records) {
      expect(record["usage"]).toEqual(NO_USAGE);
      expect(record["cost_usd"]).toBeNull();
      expect(record["stage"]).toBe("verify.implementer");
    }
  });

  it("a blocked stop records nothing and the allowed second stop records a failed run", async () => {
    const project = new Project();
    await project.toVerifying();
    project.write(configFiles());
    await project.must(
      "expect",
      "--bolt",
      BOLT,
      "--round",
      "1",
      "--role",
      "functional",
      "--agent-id",
      "a-1",
    );
    const stop = () =>
      subagentStop(
        stopOf(
          project.root,
          AGENT_TYPES.functional,
          "a-1",
          transcriptPath("usage.jsonl"),
        ),
        makeEnv(),
      );
    const first = await stop();
    expect(first.kind).toBe("block");
    expect(existsSync(boltRunsFile(project.root, BOLT))).toBe(false);
    const second = await stop();
    expect(second.kind).toBe("allow");
    const records = logObjects(boltRunsFile(project.root, BOLT));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      stage: "verify.functional-verifier",
      outcome: "failed",
      executor: "subagent",
      usage: { input_tokens: 360, output_tokens: 85 },
    });
  });

  it("an allowed stop with a valid output records a completed run", async () => {
    const project = new Project();
    await project.toVerifying();
    project.write(configFiles());
    await project.must(
      "expect",
      "--bolt",
      BOLT,
      "--round",
      "1",
      "--role",
      "security",
      "--agent-id",
      "a-1",
    );
    project.writeRoleReport("security", 1);
    const result = await subagentStop(
      stopOf(
        project.root,
        AGENT_TYPES.security,
        "a-1",
        transcriptPath("usage.jsonl"),
      ),
      makeEnv(),
    );
    expect(result.kind).toBe("allow");
    const records = logObjects(boltRunsFile(project.root, BOLT));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      stage: "verify.security-verifier",
      outcome: "completed",
    });
  });

  it("records nothing for other agent types and when no bolt is active", async () => {
    const root = hookRepo();
    const captured = await subagentStop(
      stopOf(
        root,
        AGENT_TYPES.implementer,
        "a-1",
        transcriptPath("usage.jsonl"),
      ),
      makeEnv(),
    );
    expect(captured.kind).toBe("allow");
    expect(logObjects(boltRunsFile(root, BOLT))).toHaveLength(1);

    const other = await subagentStop(
      stopOf(root, "general-purpose", "a-2", transcriptPath("usage.jsonl")),
      makeEnv(),
    );
    expect(other.kind).toBe("allow");
    expect(logObjects(boltRunsFile(root, BOLT))).toHaveLength(1);

    const idle = makeHookRepo({}, configFiles());
    const none = await subagentStop(
      stopOf(
        idle,
        AGENT_TYPES.implementer,
        "a-3",
        transcriptPath("usage.jsonl"),
      ),
      makeEnv(),
    );
    expect(none.kind).toBe("allow");
    expect(existsSync(boltRunsFile(idle, BOLT))).toBe(false);
  });

  it("missing model configuration records null assignment fields with a note", async () => {
    const root = hookRepo({
      [`memory-bank/bolts/${BOLT}/bolt.md`]: BOLT_MD,
    });
    const result = await subagentStop(
      stopOf(
        root,
        AGENT_TYPES.implementer,
        "a-1",
        transcriptPath("usage.jsonl"),
      ),
      makeEnv(),
    );
    expect(result.kind).toBe("allow");
    const [record] = logObjects(boltRunsFile(root, BOLT));
    expect(record).toMatchObject({
      stage: "verify.implementer",
      tier: null,
      model: null,
      effort: null,
      complexity: null,
      provenance: null,
      usage: { input_tokens: 360, output_tokens: 85 },
      cost_usd: null,
    });
    const notes = record?.["notes"] as string[];
    expect(notes.some((note) => note.startsWith("unresolved: "))).toBe(true);
  });

  it("a capture failure goes to stderr and never changes the stop decision", async () => {
    const good = hookRepo();
    const ok = await subagentStop(
      stopOf(
        good,
        AGENT_TYPES.implementer,
        "a-1",
        transcriptPath("usage.jsonl"),
      ),
      makeEnv(),
    );
    expect(ok.kind).toBe("allow");
    expect(logObjects(boltRunsFile(good, BOLT))).toHaveLength(1);

    const broken = hookRepo({ ...configFiles(), "target.txt": "keep\n" });
    link(broken, boltRunsRel(BOLT), join(broken, "target.txt"));
    const env = makeEnv();
    const failed = await subagentStop(
      stopOf(
        broken,
        AGENT_TYPES.implementer,
        "a-1",
        transcriptPath("usage.jsonl"),
      ),
      env,
    );
    expect(failed.kind).toBe("allow");
    expect(env.lines.join("")).toMatch(/model-runs/);
    expect(readFileSync(join(broken, "target.txt"), "utf8")).toBe("keep\n");
  });
});
