// EN: Tests of the verifier registry (stories custom-verifier-registry AC-1, AC-6 and verifier-selection AC-3): entry
// EN: validation, role ordering, selection rules and the readiness check.
// RU: Тесты реестра верификаторов (истории custom-verifier-registry AC-1, AC-6 и verifier-selection AC-3): проверка
// RU: записей, порядок ролей, правила выбора и проверка готовности.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, makeTempDir } from "../../shared/test-helpers.js";
import {
  BUILTIN_ROLES,
  checkSelector,
  checkVerifier,
  compareRoles,
  orderRoles,
  parseCustomVerifiers,
  readCustomVerifiers,
  selectRoles,
  type CustomVerifier,
} from "./registry.js";

afterEach(cleanupTempDirs);

const PERF: CustomVerifier = {
  id: "performance",
  agent: "aidlc-performance-reviewer",
  description: "Performance review",
};
const A11Y: CustomVerifier = {
  id: "accessibility",
  agent: "aidlc-a11y-reviewer",
  description: "Accessibility review",
};

function parse(value: unknown): { list: CustomVerifier[]; problems: string[] } {
  const problems: string[] = [];
  const list = parseCustomVerifiers(value, "verifiers", problems);
  return { list, problems };
}

describe("parseCustomVerifiers (custom-verifier-registry AC-1)", () => {
  it("accepts an entry with id, agent and description", () => {
    expect(parse([PERF])).toEqual({ list: [PERF], problems: [] });
  });

  it("treats an absent key as an empty registry", () => {
    expect(parse(undefined)).toEqual({ list: [], problems: [] });
  });

  it.each([...BUILTIN_ROLES, "refuter", "gate"])(
    "refuses to redefine the reserved id %s",
    (id) => {
      const { problems } = parse([{ ...PERF, id }]);
      expect(problems.join("\n")).toMatch(/cannot be redefined/);
    },
  );

  it.each(["Performance", "perf_x", "-perf", "perf-", "1perf", ""])(
    "refuses the id %j that is not kebab-case",
    (id) => {
      expect(parse([{ ...PERF, id }]).problems.join("\n")).toMatch(
        /verifiers\[0\]\.id: must be a kebab-case id/,
      );
    },
  );

  it("refuses a duplicate id and a duplicate agent", () => {
    expect(parse([PERF, { ...A11Y, id: "performance" }]).problems).toEqual([
      'verifiers[1].id: duplicate verifier id "performance"',
    ]);
    expect(parse([PERF, { ...A11Y, agent: PERF.agent }]).problems).toEqual([
      `verifiers[1].agent: "${PERF.agent}" is already used by a verifier`,
    ]);
  });

  it("refuses the agent of a built-in role", () => {
    expect(
      parse([{ ...PERF, agent: "aidlc-security-verifier" }]).problems,
    ).toHaveLength(1);
  });

  it("names every missing field and unknown key", () => {
    const { problems } = parse([{ id: "x-y", extra: 1 }]);
    expect(problems.join("\n")).toMatch(/verifiers\[0\]\.extra: unknown key/);
    expect(problems.join("\n")).toMatch(/verifiers\[0\]\.agent/);
    expect(problems.join("\n")).toMatch(/verifiers\[0\]\.description/);
  });

  it("refuses a value that is not a list", () => {
    expect(parse({ id: "x" }).problems).toEqual([
      "verifiers: must be an array",
    ]);
  });
});

describe("role order (custom-verifier-registry AC-2)", () => {
  it("puts the built-in roles first in canonical order, then custom ids alphabetically", () => {
    expect(
      orderRoles(["zeta", "edge-case", "alpha", "security", "functional"]),
    ).toEqual(["security", "functional", "edge-case", "alpha", "zeta"]);
    expect(compareRoles("alpha", "security")).toBeGreaterThan(0);
    expect(compareRoles("security", "alpha")).toBeLessThan(0);
    expect(compareRoles("alpha", "alpha")).toBe(0);
  });

  it("drops duplicates", () => {
    expect(orderRoles(["security", "security"])).toEqual(["security"]);
  });
});

describe("selectRoles (verifier-selection AC-2, AC-3)", () => {
  const base = {
    custom: [PERF],
    requiredRoles: ["security"],
  };

  it("init-refuses-unselected-roles AC-4 refuses a bolt that selects no roles instead of taking a default", () => {
    const { roles, problems } = selectRoles({ ...base, requested: undefined });
    expect(roles).toEqual([]);
    expect(problems.join("\n")).toContain("verification.roles: missing");
  });

  it.each(["", "  ", " Coordinator ", "AGENT", "worker", "auto", "default", 7])(
    "init-refuses-unselected-roles AC-2 refuses the selector %j",
    (value) => {
      const problems: string[] = [];
      expect(checkSelector(value, problems)).toBe("");
      expect(problems.join("\n")).toContain("verification.roles_selected_by");
    },
  );

  it("init-refuses-unselected-roles AC-3 keeps a developer name as written", () => {
    const problems: string[] = [];
    expect(checkSelector("Hana K", problems)).toBe("Hana K");
    expect(problems).toEqual([]);
  });

  it("takes the requested roles in canonical order", () => {
    expect(
      selectRoles({ ...base, requested: ["performance", "security"] }),
    ).toEqual({ roles: ["security", "performance"], problems: [] });
  });

  it("refuses a selection without a required role and names it", () => {
    const { problems } = selectRoles({ ...base, requested: ["functional"] });
    expect(problems.join("\n")).toContain('required role "security"');
  });

  it("refuses an unregistered role and names it", () => {
    const { problems } = selectRoles({
      ...base,
      requested: ["security", "poetry"],
    });
    expect(problems.join("\n")).toContain('role "poetry" is not registered');
  });

  it("refuses an empty selection and a non-list", () => {
    expect(
      selectRoles({ ...base, requested: [] }).problems.join("\n"),
    ).toContain("must not be empty");
    expect(
      selectRoles({ ...base, requested: "security" }).problems.join("\n"),
    ).toContain("must be an array of role ids");
  });

  it("allows a selection without security when required_roles is empty", () => {
    expect(
      selectRoles({ ...base, requiredRoles: [], requested: ["functional"] }),
    ).toEqual({ roles: ["functional"], problems: [] });
  });
});

function repo(files: Record<string, string>): string {
  const root = makeTempDir("aidlc-registry-");
  for (const [path, text] of Object.entries(files)) {
    const full = join(root, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, text);
  }
  return root;
}

const AGENT = (tools: string): string =>
  `---\nname: aidlc-performance-reviewer\ntools: ${tools}\n---\nbody\n`;

describe("readCustomVerifiers", () => {
  it("reads the registry of memory-bank/verification.yaml", () => {
    const root = repo({
      "memory-bank/verification.yaml": `verifiers:\n  - { id: performance, agent: aidlc-performance-reviewer, description: Performance review }\n`,
    });
    expect(readCustomVerifiers(root)).toEqual([PERF]);
  });

  it("returns nothing for a missing file, broken YAML or an invalid list", () => {
    expect(readCustomVerifiers(repo({}))).toEqual([]);
    expect(
      readCustomVerifiers(repo({ "memory-bank/verification.yaml": "a: [" })),
    ).toEqual([]);
    expect(
      readCustomVerifiers(
        repo({
          "memory-bank/verification.yaml": "verifiers: [{ id: security }]",
        }),
      ),
    ).toEqual([]);
  });
});

describe("checkVerifier (custom-verifier-registry AC-6)", () => {
  const stages = new Set(["verify.performance"]);

  it("passes when the entry, the agent definition and the stage exist", () => {
    const root = repo({
      ".claude/agents/aidlc-performance-reviewer.md": AGENT(
        "Read, Grep, Glob, Bash, Write",
      ),
    });
    expect(
      checkVerifier({ root, id: "performance", custom: [PERF], stages }),
    ).toEqual([]);
  });

  it("names an id missing from the registry", () => {
    const root = repo({});
    expect(
      checkVerifier({ root, id: "performance", custom: [], stages })[0],
    ).toMatch(/registry entry: verifier "performance" is not registered/);
  });

  it("names a missing agent definition", () => {
    const problems = checkVerifier({
      root: repo({}),
      id: "performance",
      custom: [PERF],
      stages,
    });
    expect(problems).toEqual([
      "agent definition: .claude/agents/aidlc-performance-reviewer.md does not exist",
    ]);
  });

  it("names a missing model stage", () => {
    const root = repo({
      ".claude/agents/aidlc-performance-reviewer.md": AGENT("Read, Write"),
    });
    expect(
      checkVerifier({
        root,
        id: "performance",
        custom: [PERF],
        stages: new Set(),
      }),
    ).toEqual([
      "model stage: verify.performance does not exist in the catalogue",
    ]);
  });

  it.each(["Read, Edit", "Read, WebFetch, Write", "Agent"])(
    "refuses an agent that declares %s",
    (tools) => {
      const root = repo({
        ".claude/agents/aidlc-performance-reviewer.md": AGENT(tools),
      });
      const problems = checkVerifier({
        root,
        id: "performance",
        custom: [PERF],
        stages,
      });
      expect(problems).toHaveLength(1);
      expect(problems[0]).toMatch(
        /declares tools beyond the read-only tools and Write/,
      );
    },
  );

  it("refuses an agent that declares no tools", () => {
    const root = repo({
      ".claude/agents/aidlc-performance-reviewer.md": "---\nname: x\n---\n",
    });
    expect(
      checkVerifier({ root, id: "performance", custom: [PERF], stages })[0],
    ).toMatch(/declares no tools/);
  });

  it("accepts a YAML list of tools", () => {
    const root = repo({
      ".claude/agents/aidlc-performance-reviewer.md":
        "---\ntools:\n  - Read\n  - Write\n---\n",
    });
    expect(
      checkVerifier({ root, id: "performance", custom: [PERF], stages }),
    ).toEqual([]);
  });

  it("checks a built-in role against its catalogue stage", () => {
    const root = repo({
      ".claude/agents/aidlc-edge-case-auditor.md": AGENT("Read, Write"),
    });
    expect(
      checkVerifier({
        root,
        id: "edge-case",
        custom: [],
        stages: new Set(["verify.edge-case-auditor"]),
      }),
    ).toEqual([]);
  });
});
