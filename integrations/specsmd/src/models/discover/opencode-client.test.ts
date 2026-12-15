// EN: Tests of the `opencode` client: catalogue descriptor, project validation, free-model discovery and probe, Orca launch.
// RU: Тесты клиента `opencode`: описание в каталоге, проверка проекта, обнаружение и проверка бесплатных моделей, запуск Orca.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { ROOT } from "../catalog/test-helpers.js";
import { loadBuiltinCatalogue } from "../catalog/catalogue.js";
import { runIn } from "../cli/test-helpers.js";
import { validateClientProfile } from "../config/profiles.js";
import { mapEffort } from "../config/profiles.js";
import { selectBackend } from "../../run/select.js";
import { buildAgentLaunch } from "../../run/launch.js";
import {
  PROJECT_REL,
  SCRIPTS_DIR,
  cleanupTempDirs,
  existsIn,
  makeRoot,
  readIn,
  writeIn,
  CATALOGUE_REL,
} from "./test-helpers.js";

afterEach(() => {
  cleanupTempDirs();
  Reflect.deleteProperty(process.env, "FAKE_OPENCODE_FAIL");
});

const FAKE = join(SCRIPTS_DIR, "fake-opencode.mjs");

// EN: Fixture root whose catalogue holds the real opencode descriptor with commands pointed at the fake client.
// RU: Корень-фикстура, каталог которой содержит настоящее описание opencode с командами фиктивного клиента.
function opencodeRoot(): string {
  const root = makeRoot();
  const real = parse(
    readFileSync(join(ROOT, ".specsmd/aidlc/model-catalog.yaml"), "utf8"),
  ) as { clients: Record<string, Record<string, unknown>> };
  const descriptor = {
    ...real.clients["opencode"],
    list_command: ["node", FAKE, "models"],
    probe_command: ["node", FAKE, "run", "-m", "{model}", "--format", "json"],
  };
  const text = readIn(root, CATALOGUE_REL).replace(
    "stages:",
    `  opencode: ${JSON.stringify(descriptor)}\nstages:`,
  );
  writeIn(root, CATALOGUE_REL, text);
  return root;
}

const FREE = ["opencode/alpha-free", "opencode/bad-free", "opencode/beta-free"];

describe("opencode-client-profile", () => {
  it("AC-1: the catalogue holds the opencode client", () => {
    const client = loadBuiltinCatalogue(ROOT).clients["opencode"];
    expect(client).toMatchObject({
      executor_kinds: ["orca"],
      orca_agent: "opencode",
      list_command: ["opencode", "models"],
    });
    expect(client?.probe_command).toEqual([
      "opencode",
      "run",
      "-m",
      "{model}",
      "--format",
      "json",
      "Reply with: ok",
    ]);
  });

  it("AC-2: a profile with only the free tier is valid, a profile without it stays valid", () => {
    expect(
      validateClientProfile(
        { tiers: { free: { models: ["opencode/alpha-free"] } } },
        "clients.opencode",
      ),
    ).toEqual([]);
    expect(
      validateClientProfile(
        {
          tiers: {
            fast: { models: ["a"] },
            standard: { models: ["b"] },
            deep: { models: ["c"] },
          },
        },
        "clients.x",
      ),
    ).toEqual([]);
    expect(
      validateClientProfile({ tiers: { fast: { models: ["a"] } } }, "p"),
    ).not.toEqual([]);
    expect(
      validateClientProfile({ tiers: { free: { models: ["a b"] } } }, "p"),
    ).not.toEqual([]);
  });

  it("AC-3: the Orca launch carries --agent and --model and never --effort", () => {
    const descriptor = loadBuiltinCatalogue(ROOT).clients["opencode"];
    expect(descriptor).toBeDefined();
    const effort = mapEffort({}, "high");
    expect(effort).toBeNull();
    const { argv } = buildAgentLaunch({
      binary: "orca-ide",
      agent: descriptor?.orca_agent ?? "",
      worktree: "/w",
      brief: "/b.md",
      model: "opencode/alpha-free",
      effort,
    });
    const text = argv.join(" ");
    expect(text).toContain("--agent opencode --model opencode/alpha-free");
    expect(argv).not.toContain("--effort");
  });

  it("AC-4: a native subagent executor is refused for opencode", async () => {
    await expect(
      selectBackend(
        {
          flag: "subagent",
          intentSetting: null,
          personal: null,
          projectSetting: "auto",
          client: "opencode",
          bolt: {
            id: "u-b-1a2b3c4d",
            type: "simple-construction-bolt",
            avgComplexity: 1,
            storiesCount: 1,
          },
          orcaRequired: [],
          coordinatorMode: null,
          acceptCoordinatorPrompts: false,
        },
        () =>
          Promise.resolve({
            binary: "orca-ide",
            reachable: true,
            callerIsWorker: false,
            notes: [],
          }),
      ),
    ).rejects.toThrow(/no subagent executor kind/);
  });
});

describe("discover-free-models", () => {
  it("AC-1, AC-4: records exactly the free ids in listed order", async () => {
    const root = opencodeRoot();
    const run = await runIn(root, ["discover", "--client", "opencode"]);
    expect(run.code).toBe(0);
    const doc = parse(readIn(root, PROJECT_REL)) as {
      clients: { opencode: { tiers: Record<string, { models: string[] }> } };
    };
    expect(doc.clients.opencode.tiers).toEqual({ free: { models: FREE } });
    expect(readIn(root, PROJECT_REL)).not.toMatch(/big-pickle|anthropic|paid/);
  });

  it("AC-2: a probe error event is recorded as failed with the class only", async () => {
    const root = opencodeRoot();
    const run = await runIn(root, [
      "discover",
      "--client",
      "opencode",
      "--probe",
    ]);
    expect(run.code).toBe(4);
    const text = readIn(root, PROJECT_REL);
    const doc = parse(text) as {
      clients: { opencode: { models: Record<string, { probe: string }> } };
    };
    const models = doc.clients.opencode.models;
    expect(models["opencode/alpha-free"]?.probe).toBe("ok");
    expect(models["opencode/beta-free"]?.probe).toBe("ok");
    expect(models["opencode/bad-free"]?.probe).toBe("failed:ProviderAuthError");
    expect(text).not.toContain("SECRET-TEXT");
    expect(run.stdout).not.toContain("SECRET-TEXT");
  });

  it("AC-3: a failing list command reports the client unavailable and writes nothing", async () => {
    const root = opencodeRoot();
    process.env["FAKE_OPENCODE_FAIL"] = "1";
    const run = await runIn(root, ["discover", "--client", "opencode"]);
    expect(run.code).not.toBe(0);
    expect(run.stderr).toMatch(/list command failed/);
    expect(
      existsIn(root, PROJECT_REL) && /opencode/.test(readIn(root, PROJECT_REL)),
    ).toBe(false);
  });
});
