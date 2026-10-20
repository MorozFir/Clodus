// EN: Autonomy level of an intent: project default, intent override, `autonomy get` and `autonomy set`.
// RU: Уровень автономности интента: умолчание проекта, переопределение интентом, `autonomy get` и `autonomy set`.
import {
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { join, resolve } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { FrontmatterDocument } from "../shared/frontmatter.js";
import {
  cleanupTempDirs,
  makeTempDir,
  writeFiles,
} from "../shared/test-helpers.js";
import { runAutonomyCommand, runDecideAllowedCommand } from "./commands.js";
import type { CommandResult } from "./commands.js";

afterEach(cleanupTempDirs);

const NOW = "2026-10-19T19:30:00Z";
const INTENT = "demo-intent";
const HUMAN = "Egor Morozov";
const PROJECT_FILE = "memory-bank/autonomy.yaml";
const SCHEMA_LINE = "schema: aidlc-autonomy/v1";

const requirementsPath = (intent: string): string =>
  `memory-bank/intents/${intent}/requirements.md`;
const eventsPath = (intent: string): string =>
  `memory-bank/intents/${intent}/events.jsonl`;

// EN: Repository root, four levels above this file (integrations/specsmd/src/autonomy).
// RU: Корень репозитория, на четыре уровня выше этого файла (integrations/specsmd/src/autonomy).
const REPO_ROOT = resolve(import.meta.dirname, "..", "..", "..", "..");

const BODY =
  '\n# Requirements: demo-intent\n\nBody with trailing blanks   \nand "quotes" and a rule:\n\n---\n\nend\n';

/**
 * EN: `requirements.md` with several frontmatter keys, a comment and a nested map; the `autonomy` line is optional.
 * RU: `requirements.md` с несколькими ключами, комментарием и вложенной картой; строка `autonomy` необязательна.
 */
function requirements(autonomyLine: string | null, body = BODY): string {
  return [
    "---",
    `intent: ${INTENT}`,
    "phase: construction",
    "status: in-progress",
    "# the level is chosen at intent creation",
    ...(autonomyLine === null ? [] : [autonomyLine]),
    "created: 2026-10-19T17:50:45Z",
    "git:",
    "  topic_branch: feature/demo",
    "  base_branch: dev",
    "---",
  ]
    .join("\n")
    .concat("\n", body);
}

function projectFile(defaultLevel: string, extra: string[] = []): string {
  return [SCHEMA_LINE, `default_level: ${defaultLevel}`, ...extra, ""].join(
    "\n",
  );
}

function makeRoot(files: Record<string, string>): string {
  const root = makeTempDir("aidlc-autonomy-");
  writeFiles(root, files);
  return root;
}

function autonomy(root: string, ...argv: string[]): Promise<CommandResult> {
  return runAutonomyCommand(argv, { root, now: () => NOW });
}

function decideAllowed(
  root: string,
  ...argv: string[]
): Promise<CommandResult> {
  return runDecideAllowedCommand(argv, { root, now: () => NOW });
}

function jsonOf(result: CommandResult): Record<string, unknown> {
  expect(result.exitCode, result.stderr).toBe(0);
  return JSON.parse(result.stdout) as Record<string, unknown>;
}

async function getIntent(
  root: string,
  intent = INTENT,
): Promise<Record<string, unknown>> {
  return jsonOf(await autonomy(root, "get", "--intent", intent, "--json"));
}

function read(root: string, path: string): string {
  return readFileSync(join(root, path), "utf8");
}

// EN: Every file below `root` (relative path -> content), to prove that nothing changed.
// RU: Все файлы внутри `root` (относительный путь -> содержимое), чтобы доказать отсутствие изменений.
function snapshot(root: string): Record<string, string> {
  const files: Record<string, string> = {};
  const walk = (dir: string, prefix: string): void => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name);
      const rel = prefix === "" ? name : `${prefix}/${name}`;
      if (statSync(full).isDirectory()) {
        walk(full, rel);
      } else {
        files[rel] = readFileSync(full, "utf8");
      }
    }
  };
  walk(root, "");
  return files;
}

function eventLines(root: string, intent = INTENT): string[] {
  return read(root, eventsPath(intent))
    .split("\n")
    .filter((line) => line !== "");
}

describe("autonomy get", () => {
  it("autonomy-level-setting AC-1 no project file and no intent key resolves supervised from default", async () => {
    const root = makeRoot({ [requirementsPath(INTENT)]: requirements(null) });

    const result = await autonomy(root, "get", "--intent", INTENT, "--json");

    expect(result.exitCode, result.stderr).toBe(0);
    expect(result.stdout).toMatch(
      /^\{"intent":"demo-intent","level":"supervised","source":"default"[,}]/,
    );
    const json = JSON.parse(result.stdout) as Record<string, unknown>;
    expect(Object.keys(json).slice(0, 3)).toEqual([
      "intent",
      "level",
      "source",
    ]);
    expect(json).toMatchObject({
      intent: INTENT,
      level: "supervised",
      source: "default",
    });
  });

  it("autonomy-level-setting AC-2 project default applies to an intent without autonomy key", async () => {
    const root = makeRoot({
      [PROJECT_FILE]: projectFile("assisted"),
      [requirementsPath(INTENT)]: requirements(null),
    });

    const json = await getIntent(root);

    expect(Object.keys(json).slice(0, 3)).toEqual([
      "intent",
      "level",
      "source",
    ]);
    expect(json).toMatchObject({
      intent: INTENT,
      level: "assisted",
      source: "project",
    });
  });

  it("autonomy-level-setting AC-2 intent autonomy key overrides every project default", async () => {
    const projects: (string | null)[] = [
      null,
      "supervised",
      "assisted",
      "autonomous",
    ];
    for (const project of projects) {
      const root = makeRoot({
        ...(project === null ? {} : { [PROJECT_FILE]: projectFile(project) }),
        [requirementsPath(INTENT)]: requirements("autonomy: autonomous"),
      });

      const json = await getIntent(root);

      expect(json, `project default ${String(project)}`).toMatchObject({
        intent: INTENT,
        level: "autonomous",
        source: "intent",
      });
    }
  });

  it("autonomy-level-setting AC-5 two intents keep their own levels and the project default is recommended", async () => {
    const root = makeRoot({
      [PROJECT_FILE]: projectFile("assisted"),
      [requirementsPath("alpha-intent")]: requirements("autonomy: supervised"),
      [requirementsPath("beta-intent")]: requirements("autonomy: autonomous"),
    });

    const alpha = await getIntent(root, "alpha-intent");
    const beta = await getIntent(root, "beta-intent");
    const project = jsonOf(await autonomy(root, "get", "--project", "--json"));

    expect(alpha).toMatchObject({
      intent: "alpha-intent",
      level: "supervised",
      source: "intent",
    });
    expect(beta).toMatchObject({
      intent: "beta-intent",
      level: "autonomous",
      source: "intent",
    });
    expect(project).toMatchObject({
      level: "assisted",
      source: "project",
      recommended: true,
    });
  });

  it("autonomy-level-setting EC-6 deleting autonomy.yaml mid-intent falls back to the intent value or supervised", async () => {
    const root = makeRoot({
      [PROJECT_FILE]: projectFile("assisted"),
      [requirementsPath("plain-intent")]: requirements(null),
      [requirementsPath("pinned-intent")]: requirements("autonomy: autonomous"),
    });
    expect(await getIntent(root, "plain-intent")).toMatchObject({
      level: "assisted",
      source: "project",
    });

    rmSync(join(root, PROJECT_FILE));

    expect(await getIntent(root, "plain-intent")).toMatchObject({
      intent: "plain-intent",
      level: "supervised",
      source: "default",
    });
    expect(await getIntent(root, "pinned-intent")).toMatchObject({
      intent: "pinned-intent",
      level: "autonomous",
      source: "intent",
    });
  });
});

describe("autonomy set", () => {
  it("autonomy-level-setting AC-3 intent set rewrites only the autonomy key and appends one change line", async () => {
    const original = requirements("autonomy: assisted");
    const previousLine = '{"v":1,"type":"note","intent":"demo-intent"}\n';
    const root = makeRoot({
      [PROJECT_FILE]: projectFile("supervised"),
      [requirementsPath(INTENT)]: original,
      [eventsPath(INTENT)]: previousLine,
    });

    const result = await autonomy(
      root,
      "set",
      "--intent",
      INTENT,
      "--level",
      "autonomous",
      "--set-by",
      HUMAN,
      "--reason",
      "plan is trusted",
    );

    expect(result.exitCode, result.stderr).toBe(0);
    expect(result.stdout.trim()).toBe("demo-intent: assisted -> autonomous");
    const written = read(root, requirementsPath(INTENT));
    const withoutAutonomy = (text: string): string[] =>
      text.split("\n").filter((line) => !line.startsWith("autonomy:"));
    expect(withoutAutonomy(written)).toEqual(withoutAutonomy(original));
    const document = FrontmatterDocument.parse(written);
    expect(document.get("autonomy")).toBe("autonomous");
    expect(document.body.toString("utf8")).toBe(BODY);
    expect(read(root, eventsPath(INTENT))).toBe(
      previousLine +
        '{"v":1,"type":"autonomy-change","intent":"demo-intent","scope":"intent","from":"assisted","to":"autonomous","set_by":"Egor Morozov","reason":"plan is trusted","at":"2026-10-19T19:30:00Z"}\n',
    );
    expect(await getIntent(root)).toMatchObject({
      level: "autonomous",
      source: "intent",
    });
  });

  it("autonomy-level-setting AC-3 property set keeps every other frontmatter byte and the body", async () => {
    const scalar = fc.oneof(
      fc.constantFrom(
        "007",
        "1.50",
        "'single quoted'",
        '"double quoted"',
        "yes",
        "~",
        "2026-10-19",
        "[a, b]",
        "{x: 1}",
        "plain text  with  blanks",
      ),
      fc.stringMatching(/^[a-z][a-z0-9 ._-]{0,14}[a-z0-9]$/),
    );
    const entry = fc.record({
      key: fc
        .stringMatching(/^[a-z][a-z_]{0,7}$/)
        .filter((key) => key !== "autonomy"),
      value: scalar,
      comment: fc.option(fc.stringMatching(/^[a-z ]{0,12}$/), {
        nil: undefined,
      }),
    });
    const input = fc.record({
      entries: fc.uniqueArray(entry, {
        selector: (item) => item.key,
        maxLength: 6,
      }),
      position: fc.nat(),
      eol: fc.constantFrom("\n", "\r\n"),
      body: fc.string({ unit: "grapheme", maxLength: 120 }),
    });

    await fc.assert(
      fc.asyncProperty(input, async ({ entries, position, eol, body }) => {
        const lines = entries.flatMap(({ key, value, comment }) =>
          comment === undefined
            ? [`${key}: ${value}`]
            : [`# ${comment}`, `${key}: ${value}`],
        );
        lines.splice(position % (lines.length + 1), 0, "autonomy: assisted");
        const original = `---${eol}${lines.join(eol)}${eol}---${eol}${body}`;
        const root = makeRoot({ [requirementsPath(INTENT)]: original });

        const result = await autonomy(
          root,
          "set",
          "--intent",
          INTENT,
          "--level",
          "autonomous",
          "--set-by",
          HUMAN,
        );

        expect(result.exitCode, result.stderr).toBe(0);
        const written = read(root, requirementsPath(INTENT));
        const withoutAutonomy = (text: string): string[] =>
          text.split("\n").filter((line) => !line.startsWith("autonomy:"));
        expect(withoutAutonomy(written)).toEqual(withoutAutonomy(original));
        const document = FrontmatterDocument.parse(written);
        expect(document.get("autonomy")).toBe("autonomous");
        expect(document.body.toString("utf8")).toBe(body);
      }),
      { numRuns: 30, includeErrorInReport: true },
    );
  });

  it("autonomy-level-setting AC-4 project set creates autonomy.yaml with schema, default_level and history", async () => {
    const root = makeRoot({ [requirementsPath(INTENT)]: requirements(null) });

    const result = await autonomy(
      root,
      "set",
      "--project",
      "--level",
      "assisted",
      "--set-by",
      HUMAN,
      "--reason",
      "ship the default",
    );

    expect(result.exitCode, result.stderr).toBe(0);
    expect(result.stdout.trim()).toBe("project: supervised -> assisted");
    const file = parse(read(root, PROJECT_FILE)) as Record<string, unknown>;
    expect(Object.keys(file)[0]).toBe("schema");
    expect(file["schema"]).toBe("aidlc-autonomy/v1");
    expect(file["default_level"]).toBe("assisted");
    const history = file["history"] as Record<string, unknown>[];
    expect(history).toEqual([
      {
        from: "supervised",
        to: "assisted",
        set_by: HUMAN,
        reason: "ship the default",
        at: NOW,
      },
    ]);
    expect(Object.keys(history[0] ?? {})).toEqual([
      "from",
      "to",
      "set_by",
      "reason",
      "at",
    ]);
    expect(Object.keys(snapshot(root))).toEqual([
      PROJECT_FILE,
      requirementsPath(INTENT),
    ]);
  });

  it("autonomy-level-setting AC-4 project set updates default_level and appends to history", async () => {
    const earlier = {
      from: "assisted",
      to: "supervised",
      set_by: "Hana",
      reason: null,
      at: "2026-10-18T10:00:00Z",
    };
    const root = makeRoot({
      [PROJECT_FILE]: projectFile("supervised", [
        "history:",
        "  - from: assisted",
        "    to: supervised",
        "    set_by: Hana",
        "    reason: null",
        "    at: 2026-10-18T10:00:00Z",
      ]),
    });

    const result = await autonomy(
      root,
      "set",
      "--project",
      "--level",
      "autonomous",
      "--set-by",
      HUMAN,
      "--reason",
      "release week",
    );

    expect(result.exitCode, result.stderr).toBe(0);
    const file = parse(read(root, PROJECT_FILE)) as Record<string, unknown>;
    expect(file["schema"]).toBe("aidlc-autonomy/v1");
    expect(file["default_level"]).toBe("autonomous");
    expect(file["history"]).toEqual([
      earlier,
      {
        from: "supervised",
        to: "autonomous",
        set_by: HUMAN,
        reason: "release week",
        at: NOW,
      },
    ]);
    expect(Object.keys(snapshot(root))).toEqual([PROJECT_FILE]);
  });

  it("autonomy-level-setting AC-6 set to the level in effect prints unchanged and writes nothing", async () => {
    const cases: {
      label: string;
      files: Record<string, string>;
      argv: string[];
    }[] = [
      {
        label: "intent key equals the level",
        files: {
          [PROJECT_FILE]: projectFile("supervised"),
          [requirementsPath(INTENT)]: requirements("autonomy: assisted"),
          [eventsPath(INTENT)]: '{"v":1,"type":"note"}\n',
        },
        argv: ["--intent", INTENT, "--level", "assisted"],
      },
      {
        label: "intent inherits the level from the project",
        files: {
          [PROJECT_FILE]: projectFile("assisted"),
          [requirementsPath(INTENT)]: requirements(null),
        },
        argv: ["--intent", INTENT, "--level", "assisted"],
      },
      {
        label: "project default equals the level",
        files: {
          [PROJECT_FILE]: projectFile("assisted"),
          [requirementsPath(INTENT)]: requirements(null),
        },
        argv: ["--project", "--level", "assisted"],
      },
      {
        label: "absent project file means supervised",
        files: { [requirementsPath(INTENT)]: requirements(null) },
        argv: ["--project", "--level", "supervised"],
      },
    ];
    for (const { label, files, argv } of cases) {
      const root = makeRoot(files);
      const before = snapshot(root);

      const result = await autonomy(root, "set", ...argv, "--set-by", HUMAN);

      expect(result.exitCode, `${label}: ${result.stderr}`).toBe(0);
      expect(result.stdout.trim(), label).toBe("unchanged");
      expect(snapshot(root), label).toEqual(before);
    }
  });

  it("autonomy-level-setting AC-7 usage errors exit 2 with a message naming the problem and change nothing", async () => {
    const cases: { label: string; argv: string[]; names: RegExp[] }[] = [
      {
        label: "unknown level",
        argv: ["set", "--intent", INTENT, "--level", "full", "--set-by", HUMAN],
        names: [/full/],
      },
      {
        label: "missing --set-by",
        argv: ["set", "--intent", INTENT, "--level", "autonomous"],
        names: [/set-by/],
      },
      {
        label: "both --intent and --project",
        argv: [
          "set",
          "--intent",
          INTENT,
          "--project",
          "--level",
          "autonomous",
          "--set-by",
          HUMAN,
        ],
        names: [/intent/, /project/],
      },
      {
        label: "neither --intent nor --project",
        argv: ["set", "--level", "autonomous", "--set-by", HUMAN],
        names: [/intent/, /project/],
      },
      {
        label: "intent directory does not exist",
        argv: [
          "set",
          "--intent",
          "missing-intent",
          "--level",
          "autonomous",
          "--set-by",
          HUMAN,
        ],
        names: [/missing-intent/],
      },
    ];
    for (const { label, argv, names } of cases) {
      const root = makeRoot({
        [PROJECT_FILE]: projectFile("supervised"),
        [requirementsPath(INTENT)]: requirements("autonomy: assisted"),
      });
      const before = snapshot(root);

      const result = await autonomy(root, ...argv);

      expect(result.exitCode, label).toBe(2);
      expect(result.stdout, label).toBe("");
      for (const name of names) {
        expect(result.stderr, label).toMatch(name);
      }
      expect(snapshot(root), label).toEqual(before);
    }
  });

  it("autonomy-level-setting EC-1 legacy requirements without frontmatter resolve from project or default and refuse set", async () => {
    const legacy = "# Requirements: demo-intent\n\nNo frontmatter here.\n";
    const withProject = makeRoot({
      [PROJECT_FILE]: projectFile("assisted"),
      [requirementsPath(INTENT)]: legacy,
    });
    const withoutProject = makeRoot({ [requirementsPath(INTENT)]: legacy });

    expect(await getIntent(withProject)).toMatchObject({
      level: "assisted",
      source: "project",
    });
    expect(await getIntent(withoutProject)).toMatchObject({
      level: "supervised",
      source: "default",
    });
    const before = snapshot(withProject);
    const result = await autonomy(
      withProject,
      "set",
      "--intent",
      INTENT,
      "--level",
      "autonomous",
      "--set-by",
      HUMAN,
    );
    expect(result.exitCode).toBe(2);
    expect(result.stdout).toBe("");
    expect(result.stderr).toMatch(/frontmatter/);
    expect(snapshot(withProject)).toEqual(before);
  });

  it("autonomy-level-setting EC-4 two concurrent sets serialize and both record a change line", async () => {
    const root = makeRoot({
      [requirementsPath(INTENT)]: requirements("autonomy: assisted"),
    });

    const results = await Promise.all([
      autonomy(
        root,
        "set",
        "--intent",
        INTENT,
        "--level",
        "autonomous",
        "--set-by",
        HUMAN,
        "--reason",
        "first",
      ),
      autonomy(
        root,
        "set",
        "--intent",
        INTENT,
        "--level",
        "supervised",
        "--set-by",
        HUMAN,
        "--reason",
        "second",
      ),
    ]);

    expect(results.map((result) => result.exitCode)).toEqual([0, 0]);
    const lines = eventLines(root).map(
      (line) => JSON.parse(line) as Record<string, unknown>,
    );
    expect(lines).toHaveLength(2);
    expect(lines.map((line) => line["type"])).toEqual([
      "autonomy-change",
      "autonomy-change",
    ]);
    expect(lines[0]?.["from"]).toBe("assisted");
    expect(lines[1]?.["from"]).toBe(lines[0]?.["to"]);
    expect(lines.map((line) => String(line["to"])).sort()).toEqual([
      "autonomous",
      "supervised",
    ]);
    const document = FrontmatterDocument.parse(
      read(root, requirementsPath(INTENT)),
    );
    expect(document.get("autonomy")).toBe(lines[1]?.["to"]);
  });

  it("autonomy-level-setting EC-5 omitted reason is recorded as null", async () => {
    const root = makeRoot({
      [requirementsPath(INTENT)]: requirements("autonomy: assisted"),
    });

    const result = await autonomy(
      root,
      "set",
      "--intent",
      INTENT,
      "--level",
      "autonomous",
      "--set-by",
      HUMAN,
    );

    expect(result.exitCode, result.stderr).toBe(0);
    expect(eventLines(root)).toEqual([
      '{"v":1,"type":"autonomy-change","intent":"demo-intent","scope":"intent","from":"assisted","to":"autonomous","set_by":"Egor Morozov","reason":null,"at":"2026-10-19T19:30:00Z"}',
    ]);
  });
});

describe("autonomy configuration errors", () => {
  const projectCases: { label: string; content: string; key: string }[] = [
    {
      label: "unknown schema",
      content: "schema: aidlc-autonomy/v2\ndefault_level: assisted\n",
      key: "schema",
    },
    {
      label: "unknown key",
      content: projectFile("assisted", ["colour: blue"]),
      key: "colour",
    },
    {
      label: "invalid default_level",
      content: projectFile("full"),
      key: "default_level",
    },
  ];

  it("autonomy-level-setting AC-8 invalid configuration exits 5 naming the file and the key in every resolving command", async () => {
    const cases: {
      label: string;
      files: Record<string, string>;
      file: string;
      key: string;
    }[] = [
      ...projectCases.map(({ label, content, key }) => ({
        label,
        files: {
          [PROJECT_FILE]: content,
          [requirementsPath(INTENT)]: requirements(null),
        },
        file: PROJECT_FILE,
        key,
      })),
      {
        label: "intent autonomy outside the three levels",
        files: {
          [PROJECT_FILE]: projectFile("assisted"),
          [requirementsPath(INTENT)]: requirements("autonomy: full"),
        },
        file: requirementsPath(INTENT),
        key: "autonomy",
      },
    ];
    for (const { label, files, file, key } of cases) {
      const root = makeRoot(files);
      const before = snapshot(root);
      const runs: [string, CommandResult][] = [
        [
          "autonomy get",
          await autonomy(root, "get", "--intent", INTENT, "--json"),
        ],
        [
          "autonomy set",
          await autonomy(
            root,
            "set",
            "--intent",
            INTENT,
            "--level",
            "autonomous",
            "--set-by",
            HUMAN,
          ),
        ],
        [
          "decide-allowed",
          await decideAllowed(
            root,
            "--intent",
            INTENT,
            "--kind",
            "checkpoint",
            "--json",
          ),
        ],
      ];
      for (const [command, result] of runs) {
        const where = `${label} / ${command}`;
        expect(result.exitCode, where).toBe(5);
        expect(result.stdout, where).toBe("");
        expect(result.stderr, where).toContain(file);
        expect(result.stderr, where).toContain(key);
      }
      expect(snapshot(root), label).toEqual(before);
    }
  });

  it("autonomy-level-setting AC-8 invalid project file fails autonomy get --project with exit 5", async () => {
    for (const { label, content, key } of projectCases) {
      const root = makeRoot({ [PROJECT_FILE]: content });

      const result = await autonomy(root, "get", "--project", "--json");

      expect(result.exitCode, label).toBe(5);
      expect(result.stdout, label).toBe("");
      expect(result.stderr, label).toContain(PROJECT_FILE);
      expect(result.stderr, label).toContain(key);
    }
  });

  it("autonomy-level-setting EC-2 empty autonomy value exits 5 as an invalid value", async () => {
    const root = makeRoot({
      [PROJECT_FILE]: projectFile("assisted"),
      [requirementsPath(INTENT)]: requirements("autonomy:"),
    });

    const result = await autonomy(root, "get", "--intent", INTENT, "--json");

    expect(result.exitCode).toBe(5);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(requirementsPath(INTENT));
    expect(result.stderr).toContain("autonomy");
  });

  it("autonomy-level-setting EC-3 levels in another case exit 5", async () => {
    const cases: {
      label: string;
      files: Record<string, string>;
      file: string;
    }[] = [
      {
        label: "intent value Autonomous",
        files: {
          [requirementsPath(INTENT)]: requirements("autonomy: Autonomous"),
        },
        file: requirementsPath(INTENT),
      },
      {
        label: "project default Assisted",
        files: {
          [PROJECT_FILE]: projectFile("Assisted"),
          [requirementsPath(INTENT)]: requirements(null),
        },
        file: PROJECT_FILE,
      },
    ];
    for (const { label, files, file } of cases) {
      const root = makeRoot(files);

      const result = await autonomy(root, "get", "--intent", INTENT, "--json");

      expect(result.exitCode, label).toBe(5);
      expect(result.stdout, label).toBe("");
      expect(result.stderr, label).toContain(file);
    }
  });
});

describe("repository settings", () => {
  it("autonomy-level-setting AC-9 repository ships autonomy.yaml with schema v1 and default_level assisted", async () => {
    const path = join(REPO_ROOT, PROJECT_FILE);

    expect(existsSync(path)).toBe(true);
    const file = parse(readFileSync(path, "utf8")) as Record<string, unknown>;
    expect(file["schema"]).toBe("aidlc-autonomy/v1");
    expect(file["default_level"]).toBe("assisted");
    const project = jsonOf(
      await autonomy(REPO_ROOT, "get", "--project", "--json"),
    );
    expect(project).toMatchObject({
      level: "assisted",
      source: "project",
      recommended: true,
    });
  });
});
