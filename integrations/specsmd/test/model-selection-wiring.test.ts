// EN: Wiring of model selection into the vendored flow files, the role definitions and the project rules.
// RU: Подключение выбора моделей к вендоренным файлам процесса, определениям ролей и правилам проекта.
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { readDefinitionModel } from "../src/models/catalog/definition.js";
import { modelsCliSpec, runModelsCli } from "../src/models/cli/main.js";
import type { CommandSpec } from "../src/shared/cli.js";
import {
  REPOSITORY_ROOT,
  cleanupTempDirs,
  makeTempDir,
} from "../src/shared/test-helpers.js";

const FLOW = join(REPOSITORY_ROOT, ".specsmd", "aidlc");
const AGENTS_DIR = join(REPOSITORY_ROOT, ".claude", "agents");
const GLOBAL_OPTIONS = new Set(["json", "log-level", "help"]);
const ROLES = [
  "test-author",
  "implementer",
  "security-verifier",
  "functional-verifier",
  "edge-case-auditor",
  "finding-refuter",
];
const DESIGNED_COMMANDS = new Set([
  "resolve",
  "freeze",
  "complexity",
  "doctor",
  "discover",
  "record",
  "summary",
  "report",
]);
const FLOW_FILES = [
  "skills/inception/bolt-plan.md",
  "skills/inception/review.md",
  "skills/construction/bolt-replan.md",
  "skills/construction/bolt-start.md",
  "skills/master/project-init.md",
  "skills/master/model-setup.md",
  "agents/master-agent.md",
  "agents/inception-agent.md",
  "agents/operations-agent.md",
  "templates/construction/bolt-template.md",
  "templates/construction/bolt-types/tdd-verified-construction-bolt.md",
];

afterEach(() => {
  cleanupTempDirs();
});

function readFlow(relative: string): string {
  return readFileSync(join(FLOW, relative), "utf8").replace(/\\\r?\n\s*/g, " ");
}

function readRepository(relative: string): string {
  return readFileSync(join(REPOSITORY_ROOT, relative), "utf8");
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

function parseYaml(relative: string): Record<string, unknown> {
  return parse(readRepository(relative)) as Record<string, unknown>;
}

function asRecord(value: unknown): Record<string, unknown> {
  return (value ?? {}) as Record<string, unknown>;
}

interface DoctorRow {
  stage: string;
  level: string;
  model: string;
}

// EN: Temp root with a copy of the catalogue, the project rules and the role definitions only; the personal
// EN: settings file of a developer is absent, so results do not depend on the machine.
// RU: Временный корень с копией каталога, правил проекта и определений ролей; персональный файл настроек
// RU: разработчика отсутствует, поэтому результат не зависит от машины.
function makeIsolatedRoot(): string {
  const root = makeTempDir("aidlc-models-wiring-");
  const files = [
    ".specsmd/aidlc/model-catalog.yaml",
    "memory-bank/model-selection.yaml",
    ...ROLES.map((role) => `.claude/agents/aidlc-${role}.md`),
  ];
  for (const relative of files) {
    const target = join(root, relative);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(REPOSITORY_ROOT, relative), target);
  }
  mkdirSync(join(root, "memory-bank", "bolts"), { recursive: true });
  return root;
}

// EN: Runs `aidlc-models` in process in the isolated root and returns the exit code with the captured output.
// RU: Запускает `aidlc-models` внутри процесса в изолированном корне и возвращает код завершения с выводом.
async function runModels(
  argv: string[],
): Promise<{ code: number; stdout: string; stderr: string }> {
  let stdout = "";
  let stderr = "";
  const code = await runModelsCli(argv, {
    stdout: (text) => {
      stdout += text;
    },
    stderr: (text) => {
      stderr += text;
    },
    env: {},
    cwd: makeIsolatedRoot(),
  });
  return { code, stdout, stderr };
}

interface Call {
  command: string;
  line: string;
  options: string[];
}

function modelsCalls(text: string): Call[] {
  const found: Call[] = [];
  for (const line of text.split("\n")) {
    for (const match of line.matchAll(/aidlc-models ([a-z][a-z-]*)([^`]*)/g)) {
      const options = [
        ...(match[2] ?? "").matchAll(/(?:^|[\s[])--([a-z][a-z-]*)/g),
      ].map((option) => option[1] ?? "");
      found.push({ command: match[1] ?? "", line, options });
    }
  }
  return found;
}

describe("bolt-plan-complexity-step", () => {
  it("bolt-plan computes the level with risk flags in step 8 and shows it in the summary", () => {
    const text = readFlow("skills/inception/bolt-plan.md");
    const step = between(text, "### 8. ", "### 9. ");
    expect(step).toContain("aidlc-models complexity --bolt");
    expect(step).toContain("--risk");
    for (const flag of ["security", "data-migration", "public-interface"]) {
      expect(step, flag).toContain(flag);
    }
    const summary = text.slice(text.indexOf("### Summary (displayed to user)"));
    expect(summary).toContain("level {level}");
  });

  it("review offers an override with a reason at checkpoint 3", () => {
    const text = readFlow("skills/inception/review.md");
    const block = text.slice(text.indexOf("**Checkpoint 3**"));
    expect(block).toContain("aidlc-models complexity --bolt <bolt-id> --set");
    expect(block).toContain("--reason");
    expect(block).toMatch(/3 - Override a complexity level/);
  });

  it("bolt-template carries the models block with level, source and pin", () => {
    const text = readFlow("templates/construction/bolt-template.md");
    const section = between(text, "## Frontmatter", "\n## ");
    const fenced = /```yaml\n([\s\S]*?)```/.exec(section);
    expect(fenced).not.toBeNull();
    const body = (fenced?.[1] ?? "")
      .split("\n")
      .filter((line) => line.trim() !== "---")
      // EN: Placeholders such as {unit-slug} are not YAML; replace them with a plain scalar.
      // RU: Заполнители вида {unit-slug} не являются YAML; заменяем их простым скаляром.
      .map((line) => line.replace(/\{[^}]*\}/g, "x"))
      .join("\n");
    const models = asRecord(asRecord(parse(body))["models"]);
    const complexity = asRecord(models["complexity"]);
    expect(["low", "medium", "high"]).toContain(complexity["level"]);
    expect(["rubric", "override", "defaulted"]).toContain(complexity["source"]);
    expect(Object.keys(models)).toContain("pin");
  });

  it("bolt-replan computes the level for appended and split bolts", () => {
    const text = readFlow("skills/construction/bolt-replan.md");
    expect(
      text.split("aidlc-models complexity --bolt").length - 1,
    ).toBeGreaterThanOrEqual(2);
  });
});

describe("construction-stage-delegation", () => {
  const text = readFlow("skills/construction/bolt-start.md");

  it("bolt-start freezes the assignment in step 6 before stage work", () => {
    const step = between(text, "### 6. ", "### 7. ");
    expect(step).toContain("aidlc-models freeze --bolt");
    expect(text.indexOf("aidlc-models freeze")).toBeLessThan(
      text.indexOf("### 7. "),
    );
  });

  // EN: Amended by bolt-execution-runner-44ef99e2 (decision D2/D3): stage delegation is removed; step 7 names the
  // EN: runner of the one execution model instead of `aidlc-models delegate`.
  // RU: Изменено болтом bolt-execution-runner-44ef99e2 (решения D2/D3): делегирование стадий удалено; шаг 7 называет
  // RU: исполнитель единой модели выполнения вместо `aidlc-models delegate`.
  it("step 7 names the runner of the one execution model and no stage delegation", () => {
    const step = between(text, "### 7. ", "### 8. ");
    expect(step).not.toContain("aidlc-models delegate");
    expect(text).toContain("aidlc-run start");
    for (const executor of ["session", "subagent", "orca"]) {
      expect(text, executor).toContain(executor);
    }
  });

  it("step 8 routes worker checkpoints to the coordinator inbox", () => {
    const step = between(text, "### 8. ", "### 8b. ");
    expect(step).toMatch(
      /Checkpoints of a bolt executed in this session run here/,
    );
    expect(step).toMatch(/aidlc-run inbox/);
  });

  it("step 7 stops the bolt on a non-zero exit", () => {
    const step = between(text, "### 7. ", "### 8. ");
    expect(step).toMatch(/non-zero exit \(3:[^)]*\)[^.]*stops the bolt/);
  });

  it("step 10 renders the model summary before the completion script", () => {
    const step = between(text, "### 10. ", "## Update Construction Log");
    const summary = step.indexOf("aidlc-models summary --bolt");
    expect(summary).toBeGreaterThanOrEqual(0);
    const command = step.indexOf("**Run this command:**");
    expect(command).toBeGreaterThan(0);
    expect(summary).toBeLessThan(command);
    expect(step.indexOf("bolt-complete.cjs {bolt-id}")).toBeGreaterThan(
      summary,
    );
  });
});

describe("verification-loop-role-models", () => {
  const bolt = readFlow(
    "templates/construction/bolt-types/tdd-verified-construction-bolt.md",
  );

  it("the bolt type describes the role models section", () => {
    const section = between(bolt, "## Role Models", "\n## ");
    expect(section).toContain(
      "aidlc-models resolve --stage verify.<role> --bolt <id> --json",
    );
    expect(section).toContain("client_effort");
    // EN: Amended by bolt-execution-runner-44ef99e2: roles no longer start through `aidlc-models delegate`.
    // RU: Изменено болтом bolt-execution-runner-44ef99e2: роли больше не запускаются через `aidlc-models delegate`.
    expect(section).not.toContain("aidlc-models delegate");
    expect(section).toContain("aidlc-hook subagent-stop");
  });

  it("every role is spawned with a reference to the role models section", () => {
    const stages = bolt.slice(bolt.indexOf("## Stages"));
    const paragraphs = stages.split(/\n\s*\n/);
    for (const role of ROLES) {
      const name = `aidlc-${role}`;
      const spawns = paragraphs.filter(
        (paragraph) =>
          paragraph.includes(name) && paragraph.includes("Role Models"),
      );
      expect(spawns.length, name).toBeGreaterThan(0);
    }
    expect(stages.split('see "Role Models"').length - 1).toBeGreaterThanOrEqual(
      5,
    );
  });

  it("role definitions keep a model in the frontmatter with bilingual comments", () => {
    for (const role of ROLES) {
      expect(
        readDefinitionModel(AGENTS_DIR, `verify.${role}`),
        role,
      ).not.toBeNull();
      const file = readRepository(`.claude/agents/aidlc-${role}.md`);
      const frontmatter = between(file.slice(3), "\n", "\n---");
      const lines = frontmatter.split("\n");
      const at = lines.findIndex((line) => line.startsWith("model:"));
      expect(at, role).toBeGreaterThan(0);
      const comments: string[] = [];
      for (let index = at - 1; lines[index]?.startsWith("#"); index -= 1) {
        comments.push(lines[index] ?? "");
      }
      expect(lines[at - 1], role).toMatch(/^# RU:/);
      expect(
        comments.some((line) => line.startsWith("# EN:")),
        role,
      ).toBe(true);
      expect(
        comments.some((line) => line.startsWith("# RU:")),
        role,
      ).toBe(true);
    }
  });

  it("at level medium every role resolves to the model of its definition", async () => {
    const result = await runModels(["doctor", "--json"]);
    expect(result.code, result.stderr).toBe(0);
    const rows = (JSON.parse(result.stdout) as { rows: DoctorRow[] }).rows;
    for (const role of ROLES) {
      const stage = `verify.${role}`;
      const row = rows.find(
        (candidate) =>
          candidate.stage === stage && candidate.level === "medium",
      );
      expect(row, stage).toBeDefined();
      expect(row?.model, stage).toBe(readDefinitionModel(AGENTS_DIR, stage));
    }
  });
});

describe("session-model-recommendation", () => {
  it("interactive agents resolve the model of their stage and tolerate a failure", () => {
    const master = readFlow("agents/master-agent.md");
    const inception = readFlow("agents/inception-agent.md");
    const operations = readFlow("agents/operations-agent.md");
    expect(master).toContain(
      "aidlc-models resolve --stage master.route --json",
    );
    expect(inception).toContain("--stage inception.requirements");
    expect(inception).toContain("inception.review");
    expect(operations).toContain("--stage operations.deploy");
    for (const text of [master, inception, operations]) {
      expect(text).toContain("Model recommendation unavailable");
      expect(text).toContain("without the comparison");
    }
  });
});

describe("init-model-discovery-step", () => {
  it("project-init has a model discovery step", () => {
    const text = readFlow("skills/master/project-init.md");
    expect(text).toMatch(/^### 8\. Model discovery/m);
    const step = between(text, "### 8. Model discovery", "\n### 9");
    expect(step).toContain("aidlc-models discover --client");
    expect(step).toContain("--probe");
    expect(step).toContain("model-setup.md");
    expect(step).toMatch(
      /offline machine the human enters the candidate file by hand/,
    );
  });

  it("model-setup documents project and personal discovery", () => {
    const text = readFlow("skills/master/model-setup.md");
    expect(text).toContain(
      "aidlc-models discover --client <client-id> --candidates <file>",
    );
    expect(text).toContain("--personal --probe");
    expect(text).toContain("schema: aidlc-models-candidates/v1");
    expect(text).toContain("aidlc-models doctor");
  });

  it("master-agent lists model-setup and routes personal discovery to personal-setup", () => {
    const text = readFlow("agents/master-agent.md");
    expect(text).toContain(".specsmd/aidlc/skills/master/model-setup.md");
    expect(text).toContain(".specsmd/aidlc/skills/master/personal-setup.md");
    expect(text).toContain("memory-bank/model-selection.local.yaml");
    // EN: The personal discovery command moved from the master agent to the personal-setup skill.
    // RU: Команда персонального обнаружения перенесена из master agent в skill personal-setup.
    expect(readFlow("skills/master/personal-setup.md")).toContain(
      "--personal [--probe]",
    );
  });

  it("the upstream manifest lists the overlay skill and the last patch", () => {
    const upstream = parseYaml("third_party/specsmd/UPSTREAM.yaml");
    expect(upstream["overlay"]).toContain(
      ".specsmd/aidlc/skills/master/model-setup.md",
    );
    const patches = upstream["patches"] as {
      id: string;
      targets: string[];
    }[];
    const patch = patches.find((entry) => entry.id === "model-selection");
    expect(patch).toBeDefined();
    // EN: Patches recorded by later intents (for example researcher-delegation) may follow model-selection.
    // RU: Патчи более поздних intent (например researcher-delegation) могут идти после model-selection.
    const ids = patches.map((entry) => entry.id);
    expect(ids.indexOf("model-selection")).toBeGreaterThan(
      ids.indexOf("git-workflow-wiring"),
    );
    expect([...(patch?.targets ?? [])].sort()).toEqual(
      [
        ".specsmd/aidlc/agents/inception-agent.md",
        ".specsmd/aidlc/agents/master-agent.md",
        ".specsmd/aidlc/agents/operations-agent.md",
        ".specsmd/aidlc/skills/construction/bolt-replan.md",
        ".specsmd/aidlc/skills/construction/bolt-start.md",
        ".specsmd/aidlc/skills/inception/bolt-plan.md",
        ".specsmd/aidlc/skills/inception/review.md",
        ".specsmd/aidlc/skills/master/project-init.md",
        ".specsmd/aidlc/templates/construction/bolt-template.md",
      ].sort(),
    );
  });
});

describe("project-model-rules-wiring", () => {
  it("the pre-tool-use hook matcher includes the Agent tool", () => {
    const settings = JSON.parse(readRepository(".claude/settings.json")) as {
      hooks: { PreToolUse: { matcher: string }[] };
    };
    const tools = (settings.hooks.PreToolUse[0]?.matcher ?? "").split("|");
    for (const tool of [
      "Agent",
      "Edit",
      "Write",
      "MultiEdit",
      "NotebookEdit",
      "Bash",
    ]) {
      expect(tools, tool).toContain(tool);
    }
  });

  it("the project rules file has discovery, constraints and prices", () => {
    const rules = parseYaml("memory-bank/model-selection.yaml");
    expect(rules["schema"]).toBe("aidlc-models/v1");
    expect(asRecord(rules["discovery"])["max_age_days"]).toBe(30);
    const stages = asRecord(asRecord(rules["constraints"])["stages"]);
    expect(asRecord(stages["verify.security-verifier"])["min_tier"]).toBe(
      "deep",
    );
    const client = asRecord(asRecord(rules["clients"])["claude-code"]);
    expect(typeof client["discovered_at"] === "string").toBe(true);
    const prices = asRecord(rules["prices"]);
    const tiers = asRecord(client["tiers"]);
    let listed = 0;
    for (const tier of Object.values(tiers)) {
      for (const model of (asRecord(tier)["models"] ?? []) as string[]) {
        listed += 1;
        const price = asRecord(prices[model]);
        expect(typeof price["input"], model).toBe("number");
        expect(typeof price["output"], model).toBe("number");
      }
    }
    expect(listed).toBeGreaterThan(0);
  });

  it("aidlc-models doctor succeeds on the repository", async () => {
    const result = await runModels(["doctor"]);
    expect(result.code, result.stderr).toBe(0);
  });
});

describe("aidlc-models calls in the flow files", () => {
  it("every call uses a designed command and options the command accepts", () => {
    const registered = new Map<string, CommandSpec>(
      modelsCliSpec.commands.map((command) => [command.name, command]),
    );
    let total = 0;
    for (const relative of FLOW_FILES) {
      for (const call of modelsCalls(readFlow(relative))) {
        total += 1;
        const label = `${relative}: ${call.line.trim()}`;
        expect(DESIGNED_COMMANDS.has(call.command), label).toBe(true);
        const spec = registered.get(call.command);
        if (spec === undefined) {
          continue;
        }
        const accepted = new Set([
          ...GLOBAL_OPTIONS,
          ...Object.keys(spec.options ?? {}),
        ]);
        for (const option of call.options) {
          expect(accepted.has(option), `${label} (--${option})`).toBe(true);
        }
      }
    }
    expect(total).toBeGreaterThan(0);
  });
});
