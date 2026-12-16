// EN: Tests of the verifier selection in the loop (stories verifier-selection AC-1..AC-5 and custom-verifier-registry
// EN: AC-2, AC-5, AC-6): init, status, expect, ingest and `verifier check` over a project with a registry.
// RU: Тесты выбора верификаторов в цикле (истории verifier-selection AC-1..AC-5 и custom-verifier-registry AC-2, AC-5,
// RU: AC-6): init, status, expect, ingest и `verifier check` над проектом с реестром.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parse, stringify } from "yaml";
import { GATE_EXIT } from "../../shared/exit-codes.js";
import { cleanupTempDirs, writeFiles } from "../../shared/test-helpers.js";
import { BOLT, Project } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const CATALOGUE = readFileSync(
  new URL("../../../../../.specsmd/aidlc/model-catalog.yaml", import.meta.url),
  "utf8",
);
const PERF = {
  id: "performance",
  agent: "aidlc-performance-reviewer",
  description: "Performance review",
};
const BOLT_FILE = `memory-bank/bolts/${BOLT}/bolt.md`;

// EN: Adds keys to `memory-bank/verification.yaml` and sets the selection of `bolt.md` before `init`.
// RU: Добавляет ключи в `memory-bank/verification.yaml` и задает выбор ролей в `bolt.md` до `init`.
function prepare(
  project: Project,
  extra: Record<string, unknown> = {},
  roles: readonly string[] = ["security", "functional", "edge-case"],
): void {
  const file = join(project.root, "memory-bank/verification.yaml");
  const config = parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  writeFileSync(file, stringify({ ...config, ...extra }));
  setRoles(project, roles);
}

function setRoles(
  project: Project,
  roles?: readonly string[],
  selector: string | null = "Test Developer",
): void {
  const lines = [
    ...(roles === undefined ? [] : [`  roles: [${roles.join(", ")}]`]),
    ...(selector === null
      ? []
      : [`  roles_selected_by: ${JSON.stringify(selector)}`]),
  ];
  const verification =
    lines.length === 0 ? "" : `verification:\n${lines.join("\n")}\n`;
  writeFileSync(
    join(project.root, BOLT_FILE),
    `---\nid: ${BOLT}\nstatus: in-progress\ntype: tdd-verified-construction-bolt\n${verification}---\n\n# Bolt\n`,
  );
}

function selected(project: Project): readonly string[] | undefined {
  return project.state().config.verifiers?.roles;
}

describe("init (verifier-selection AC-2, AC-3, AC-4)", () => {
  it("snapshots the selected built-in roles and lists them in status", async () => {
    const project = new Project();
    const init = await project.must("init", "--bolt", BOLT);
    expect(init.json["verifiers"]).toEqual([
      "security",
      "functional",
      "edge-case",
    ]);
    expect(selected(project)).toEqual(["security", "functional", "edge-case"]);
    const status = await project.must("status", "--bolt", BOLT);
    expect(status.json["verifiers"]).toEqual([
      "security",
      "functional",
      "edge-case",
    ]);
    const plain = await project.runPlain("status", "--bolt", BOLT);
    expect(plain.stdout).toContain(
      "verifiers: security, functional, edge-case",
    );
  });

  it.each([
    ["no verification block", undefined, undefined, "verification.roles"],
    ["no roles", undefined, "Hana", "verification.roles"],
    ["no selector", ["security"], undefined, "verification.roles_selected_by"],
    ["an empty selector", ["security"], "", "verification.roles_selected_by"],
    [
      "a reserved selector",
      ["security"],
      " Coordinator ",
      "verification.roles_selected_by",
    ],
  ])(
    "init-refuses-unselected-roles AC-1, AC-2, AC-4 refuses a bolt with %s and writes no state",
    async (_name, roles, selector, key) => {
      const project = new Project();
      prepare(project, { default_roles: ["security", "functional"] });
      // EN: An explicit `undefined` would take the default selector of `setRoles`.
      // RU: Явный `undefined` заменился бы выбравшим по умолчанию из `setRoles`.
      setRoles(project, roles, selector ?? null);
      const result = await project.run("init", "--bolt", BOLT);
      expect(result.code).toBe(GATE_EXIT.CONFIG);
      expect(result.stderr + result.stdout).toContain(key);
      expect(project.exists(project.rel(project.paths.statePath))).toBe(false);
    },
  );

  it("selection-recorded-in-state AC-1, AC-2 records the selector and prints it in status", async () => {
    const project = new Project();
    prepare(project);
    setRoles(project, ["security", "functional"], "Hana K");
    await project.must("init", "--bolt", BOLT);
    expect(project.state().config.verifiers?.roles_selected_by).toBe("Hana K");
    const status = await project.must("status", "--bolt", BOLT);
    expect(status.json["roles_selected_by"]).toBe("Hana K");
    const plain = await project.runPlain("status", "--bolt", BOLT);
    expect(plain.stdout).toContain(
      "verifiers: security, functional (selected by Hana K)",
    );
  });

  it("selection-recorded-in-state AC-3 prints the roles alone for a snapshot without the selector", async () => {
    const project = new Project();
    await project.must("init", "--bolt", BOLT);
    project.patchState((state) => {
      delete (state.config.verifiers as { roles_selected_by?: string })
        .roles_selected_by;
    });
    const status = await project.must("status", "--bolt", BOLT);
    expect(status.json).not.toHaveProperty("roles_selected_by");
    const plain = await project.runPlain("status", "--bolt", BOLT);
    expect(plain.stdout).toContain(
      "verifiers: security, functional, edge-case\n",
    );
    expect(plain.stdout).not.toContain("selected by");
  });

  it("snapshots verification.roles of bolt.md", async () => {
    const project = new Project();
    prepare(project, {}, ["functional", "security"]);
    await project.must("init", "--bolt", BOLT);
    expect(selected(project)).toEqual(["security", "functional"]);
  });

  it.each([
    ["omits the required role", ["functional"], /required role "security"/],
    ["lists an unregistered role", ["security", "ghost"], /role "ghost"/],
    ["is empty", [], /must not be empty/],
  ])(
    "refuses a selection that %s and writes nothing",
    async (_name, roles, pattern) => {
      const project = new Project();
      prepare(project, {}, roles);
      const result = await project.run("init", "--bolt", BOLT);
      expect(result.code).not.toBe(0);
      expect(result.stderr + result.stdout).toMatch(pattern);
      expect(project.exists(project.rel(project.paths.statePath))).toBe(false);
    },
  );

  it("a later change of bolt.md or the project config does not change the running loop", async () => {
    const project = new Project();
    prepare(project, { verifiers: [PERF] }, ["security", "performance"]);
    await project.must("init", "--bolt", BOLT);
    setRoles(project, ["security"]);
    prepare(project, { default_roles: ["security", "functional"] });
    setRoles(project, ["security", "functional"]);
    expect(selected(project)).toEqual(["security", "performance"]);
    const status = await project.must("status", "--bolt", BOLT);
    expect(status.json["verifiers"]).toEqual(["security", "performance"]);
  });

  it("a legacy snapshot without verifiers runs with the three built-in roles", async () => {
    const project = new Project();
    await project.toVerifying();
    project.patchState((state) => {
      delete (state.config as { verifiers?: unknown }).verifiers;
    });
    const status = await project.must("status", "--bolt", BOLT);
    expect(status.json["verifiers"]).toEqual([
      "security",
      "functional",
      "edge-case",
    ]);
    project.writeAllRoles(1);
    await project.must("ingest", "--bolt", BOLT, "--round", "1");
  });
});

describe("verify round of the selected roles (verifier-selection AC-1)", () => {
  it("completes when the reports of exactly the selected roles are present", async () => {
    const project = new Project();
    prepare(project, {}, ["security", "functional"]);
    await project.toVerifying();
    project.writeRoleReport("security", 1);
    project.writeRoleReport("functional", 1);
    const ingest = await project.must("ingest", "--bolt", BOLT, "--round", "1");
    expect(ingest.code).toBe(0);
    const ledger = JSON.parse(
      readFileSync(project.paths.ledgerPath, "utf8"),
    ) as { rounds: { roles: Record<string, string> }[] };
    expect(ledger.rounds[0]?.roles).toEqual({
      security: "ok",
      functional: "ok",
    });
  });

  it("fails while the report of a selected role is missing", async () => {
    const project = new Project();
    prepare(project, {}, ["security", "functional"]);
    await project.toVerifying();
    project.writeRoleReport("security", 1);
    const ingest = await project.run("ingest", "--bolt", BOLT, "--round", "1");
    expect(ingest.code).not.toBe(0);
    expect(ingest.stderr + ingest.stdout).toContain("functional.json");
  });

  it("does not read the report of a role that is not selected", async () => {
    const project = new Project();
    prepare(project, {}, ["security", "functional"]);
    await project.toVerifying();
    project.writeAllRoles(1);
    await project.must("ingest", "--bolt", BOLT, "--round", "1");
    const ledger = JSON.parse(
      readFileSync(project.paths.ledgerPath, "utf8"),
    ) as { rounds: { roles: Record<string, string> }[] };
    expect(Object.keys(ledger.rounds[0]?.roles ?? {}).sort()).toEqual([
      "functional",
      "security",
    ]);
  });

  it("expect refuses a role that is not selected and accepts a selected custom role", async () => {
    const project = new Project();
    prepare(project, { verifiers: [PERF] }, ["security", "performance"]);
    await project.toVerifying();
    const refused = await project.run(
      "expect",
      "--bolt",
      BOLT,
      "--round",
      "1",
      "--role",
      "edge-case",
      "--agent-id",
      "run-1",
    );
    expect(refused.code).not.toBe(0);
    expect(refused.stderr + refused.stdout).toContain(
      'role "edge-case" is not selected',
    );
    const accepted = await project.must(
      "expect",
      "--bolt",
      BOLT,
      "--round",
      "1",
      "--role",
      "performance",
      "--agent-id",
      "run-2",
    );
    expect(accepted.json["output"]).toBe(
      `memory-bank/bolts/${BOLT}/verification/round-1/performance.json`,
    );
  });

  it("a custom role takes part in ingest and is recorded in the ledger (custom-verifier-registry AC-2)", async () => {
    const project = new Project();
    prepare(project, { verifiers: [PERF] }, ["security", "performance"]);
    await project.toVerifying();
    project.writeRoleReport("security", 1);
    project.writeRoleReport("performance", 1);
    await project.must("ingest", "--bolt", BOLT, "--round", "1");
    const ledger = JSON.parse(
      readFileSync(project.paths.ledgerPath, "utf8"),
    ) as { rounds: { roles: Record<string, string> }[] };
    expect(ledger.rounds[0]?.roles).toEqual({
      security: "ok",
      performance: "ok",
    });
    expect(selected(project)).toEqual(["security", "performance"]);
  });

  it("--failed-role refuses a role outside the selection", async () => {
    const project = new Project();
    prepare(project, {}, ["security", "functional"]);
    await project.toVerifying();
    const result = await project.run(
      "ingest",
      "--bolt",
      BOLT,
      "--round",
      "1",
      "--failed-role",
      "edge-case",
    );
    expect(result.code).not.toBe(0);
    expect(result.stderr + result.stdout).toContain("not a selected role");
  });
});

describe("aidlc-gate verifier check (custom-verifier-registry AC-6)", () => {
  function projectWithRegistry(
    tools = "Read, Grep, Glob, Bash, Write",
  ): Project {
    const project = new Project();
    prepare(project, { verifiers: [PERF] });
    writeFiles(project.root, {
      ".specsmd/aidlc/model-catalog.yaml": CATALOGUE,
      ".claude/agents/aidlc-performance-reviewer.md": `---\nname: aidlc-performance-reviewer\ntools: ${tools}\n---\nbody\n`,
    });
    return project;
  }

  it("passes for a registered verifier with its definition and the default stage", async () => {
    const project = projectWithRegistry();
    const result = await project.run(
      "verifier",
      "check",
      "--id",
      "performance",
    );
    expect(result.code).toBe(0);
    expect(result.json["ok"]).toBe(true);
  });

  it("fails and names the missing agent definition", async () => {
    const project = projectWithRegistry();
    writeFiles(project.root, {
      ".claude/agents/aidlc-performance-reviewer.md": "",
    });
    const result = await project.run(
      "verifier",
      "check",
      "--id",
      "performance",
    );
    expect(result.code).not.toBe(0);
    expect(result.stderr + result.stdout).toContain("declares no tools");
  });

  it("fails and names an id that is not registered", async () => {
    const project = projectWithRegistry();
    const result = await project.run("verifier", "check", "--id", "ghost");
    expect(result.code).not.toBe(0);
    expect(result.stderr + result.stdout).toContain(
      'verifier "ghost" is not registered',
    );
  });

  it("fails for an agent with a tool beyond the read-only tools and Write", async () => {
    const project = projectWithRegistry("Read, Edit, Write");
    const result = await project.run(
      "verifier",
      "check",
      "--id",
      "performance",
    );
    expect(result.code).not.toBe(0);
    expect(result.stderr + result.stdout).toContain("Edit");
  });

  it("checks a built-in role", async () => {
    const project = projectWithRegistry();
    writeFiles(project.root, {
      ".claude/agents/aidlc-security-verifier.md":
        "---\nname: aidlc-security-verifier\ntools: Read, Grep, Glob, Bash, Write\n---\n",
    });
    const result = await project.run("verifier", "check", "--id", "security");
    expect(result.code).toBe(0);
  });
});
