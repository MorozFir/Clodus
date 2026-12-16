// EN: Tests of story verification-config-profiles (acceptance criteria AC-1..AC-5, edge cases EC-1..EC-3).
// RU: Тесты истории verification-config-profiles (критерии приёмки AC-1..AC-5, граничные случаи EC-1..EC-3).
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { GATE_EXIT } from "../../shared/exit-codes.js";
import { cleanupTempDirs, makeTempDir } from "../../shared/test-helpers.js";
import {
  ConfigError,
  expandCommand,
  loadEffectiveConfig,
  loadVerificationConfig,
  parseSnapshot,
  parseVerificationConfig,
  preflightTools,
  resolveEffectiveConfig as resolveWithSelection,
  snapshotConfig,
} from "./config.js";
import { fixture, FIXTURES, makeEffective } from "./test-helpers.js";

// EN: These tests cover profiles and overrides; the verifier selection is covered by `verifiers-config.test.ts`.
// RU: Эти тесты проверяют профили и переопределения; выбор верификаторов проверяется в `verifiers-config.test.ts`.
const resolveEffectiveConfig: typeof resolveWithSelection = (config, options) =>
  resolveWithSelection(config, { ...options, requireSelection: false });

afterEach(cleanupTempDirs);

// EN: The fixture predates the single review round: its removed round limits are replaced by `loop.max_fix_passes`
// EN: in the text, so the line-based edits of the tests below still apply.
// RU: Фикстура старше единственного раунда проверки: ее удаленные лимиты раундов заменяются в тексте на
// RU: `loop.max_fix_passes`, поэтому построчные правки тестов ниже по-прежнему применимы.
const LEGACY_LIMITS = /\n {2}max_rounds: \d+\n {2}max_extra_rounds: \d+\n/;
const EXAMPLE = fixture("verification.yaml").replace(
  LEGACY_LIMITS,
  "\n  max_fix_passes: 1\n",
);

type Loose = Record<string, unknown>;

function loopOf(config: { readonly loop: object }): Loose {
  return config.loop as Loose;
}

function write(root: string, path: string, content: string): void {
  const full = join(root, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

function withProfile(commandsYaml: string): string {
  return `schema: aidlc-verification/v1
default_profile: p
profiles:
  p:
    detect: [package.json]
    production_globs: ["src/**/*.ts"]
    test_globs: ["**/*.test.ts"]
    commands:
${commandsYaml}
    report_format: vitest-json
    coverage_format: lcov
    sentinel: NotImplementedError
`;
}

function expectConfigError(action: () => unknown, pattern: RegExp): void {
  try {
    action();
  } catch (error) {
    expect(error).toBeInstanceOf(ConfigError);
    expect((error as ConfigError).exitCode).toBe(GATE_EXIT.CONFIG);
    expect((error as ConfigError).message).toMatch(pattern);
    return;
  }
  throw new Error("expected ConfigError");
}

describe("parseVerificationConfig (AC-1)", () => {
  it("validates the example config of design 4.15", () => {
    const config = parseVerificationConfig(EXAMPLE, "verification.yaml");
    expect(config.schema).toBe("aidlc-verification/v1");
    expect(Object.keys(config.profiles).sort()).toEqual(["go", "ts"]);
    expect(config.profiles.ts?.commands.test).toEqual([
      "npx",
      "vitest",
      "run",
      "--reporter=json",
      "--outputFile={out}",
    ]);
    expect(config.profiles.go?.commands.typecheck).toBeNull();
    expect(config.thresholds).toEqual({
      changed_line_coverage: 0.8,
      changed_branch_coverage: 0.75,
      stability_runs: 3,
    });
    expect(EXAMPLE).not.toMatch(/max_rounds|max_extra_rounds/);
    expect(loopOf(config)["max_fix_passes"]).toBe(1);
    expect(config.loop.refuter_votes).toEqual({ default: 1, security_high: 3 });
    expect(config.mutation.mode).toBe("advisory");
    expect(config.exclusions[0]?.id).toBe("dos-volume");
  });

  it("fills the assertion and skip patterns of design 4.13 when the profile omits them", () => {
    const config = parseVerificationConfig(EXAMPLE);
    expect(config.profiles.go?.assertion_patterns).toEqual([
      "assert.",
      "require.",
      "t.Error",
      "t.Fatal",
      "expect(",
    ]);
    expect(config.profiles.ts?.skip_patterns).toEqual([
      "t.Skip",
      ".skip(",
      ".only(",
      ".todo(",
      "xit(",
      ".skipIf(",
      ".runIf(",
    ]);
  });

  it("applies defaults to omitted sections and nulls to omitted commands", () => {
    const config = parseVerificationConfig(
      withProfile('      test: [node, "--test"]'),
    );
    expect(config.thresholds.stability_runs).toBe(3);
    expect(config.loop.max_fix_attempts).toBe(2);
    expect(config.mutation.mode).toBe("advisory");
    expect(config.checkpoints.implement).toBe("auto");
    expect(config.profiles.p?.commands.lint).toBeNull();
    expect(config.profiles.p?.commands.build).toBeNull();
  });

  it("rejects an unknown schema id, unknown top-level keys and a missing test command", () => {
    expectConfigError(
      () => parseVerificationConfig("schema: other/v1\nprofiles: {}\n"),
      /schema/,
    );
    expectConfigError(
      () => parseVerificationConfig(`${EXAMPLE}\nunexpected: 1\n`),
      /unexpected/,
    );
    expectConfigError(
      () => parseVerificationConfig(withProfile('      lint: [eslint, "."]')),
      /commands\.test/,
    );
  });

  it("rejects unparsable YAML with the origin in the message", () => {
    expectConfigError(
      () => parseVerificationConfig("a: [unclosed", "memory-bank/v.yaml"),
      /memory-bank\/v\.yaml/,
    );
  });

  it("rejects a default_profile that does not exist", () => {
    expectConfigError(
      () =>
        parseVerificationConfig(
          EXAMPLE.replace("default_profile: ts", "default_profile: rust"),
        ),
      /rust/,
    );
  });
});

describe("loadVerificationConfig (EC-1)", () => {
  it("exits 5 with the path and a hint when the file is missing", async () => {
    const dir = makeTempDir();
    const path = join(dir, "memory-bank", "verification.yaml");
    await expect(loadVerificationConfig(path)).rejects.toMatchObject({
      exitCode: GATE_EXIT.CONFIG,
      message: expect.stringContaining(path) as unknown,
    });
    await expect(loadVerificationConfig(path)).rejects.toThrow(
      /create|hint|missing/i,
    );
  });

  it("loads an existing file", async () => {
    // EN: The fixture text without the removed round limits, written to a file of its own name.
    // RU: Текст фикстуры без удаленных лимитов раундов, записанный в файл с тем же именем.
    const dir = makeTempDir();
    const path = join(dir, "verification.yaml");
    write(dir, "verification.yaml", EXAMPLE);
    expect(FIXTURES).toContain("verification-gates-test-gates");
    const config = await loadVerificationConfig(path);
    expect(config.default_profile).toBe("ts");
  });
});

describe("threshold validation (EC-3)", () => {
  it.each([
    ["changed_line_coverage: 1.5", /changed_line_coverage/],
    ["changed_line_coverage: -0.1", /changed_line_coverage/],
    ["changed_branch_coverage: 2", /changed_branch_coverage/],
    ["stability_runs: 0", /stability_runs/],
    ["stability_runs: 1.5", /stability_runs/],
  ])("rejects %s", (line, pattern) => {
    const yaml = `${withProfile('      test: [node, "--test"]')}thresholds: { ${line} }\n`;
    expectConfigError(() => parseVerificationConfig(yaml), pattern);
  });

  it("accepts the boundary values 0 and 1", () => {
    const yaml = `${withProfile('      test: [node, "--test"]')}thresholds: { changed_line_coverage: 0, changed_branch_coverage: 1 }\n`;
    const config = parseVerificationConfig(yaml);
    expect(config.thresholds.changed_line_coverage).toBe(0);
    expect(config.thresholds.changed_branch_coverage).toBe(1);
    expect(config.thresholds.stability_runs).toBe(3);
  });
});

describe("commands are argument arrays (AC-3)", () => {
  it("fails with exit 5 when a command is a string", () => {
    expectConfigError(
      () => parseVerificationConfig(withProfile("      test: npm test")),
      /argument array.*commands\.test|commands\.test.*argument array/s,
    );
  });

  it("fails when a command contains a non-string or an empty program", () => {
    expectConfigError(
      () => parseVerificationConfig(withProfile("      test: [node, 1]")),
      /commands\.test/,
    );
    expectConfigError(
      () => parseVerificationConfig(withProfile('      test: [""]')),
      /commands\.test/,
    );
    expectConfigError(
      () => parseVerificationConfig(withProfile("      test: []")),
      /commands\.test/,
    );
  });

  it("fails for a string in an optional command as well", () => {
    expectConfigError(
      () =>
        parseVerificationConfig(
          withProfile('      test: [node]\n      lint: "eslint ."'),
        ),
      /commands\.lint/,
    );
  });
});

describe("placeholders (AC-4)", () => {
  it("substitutes known placeholders inside arguments", () => {
    expect(
      expandCommand(
        ["vitest", "--outputFile={out}", "--dir={dir}", "-t", "{regex}"],
        {
          out: "/tmp/r.json",
          dir: "/tmp/cov",
          regex: "^a$",
        },
      ),
    ).toEqual([
      "vitest",
      "--outputFile=/tmp/r.json",
      "--dir=/tmp/cov",
      "-t",
      "^a$",
    ]);
  });

  it("expands {packages} as a whole argument into several arguments", () => {
    expect(
      expandCommand(["go", "test", "{packages}"], { packages: ["./a", "./b"] }),
    ).toEqual(["go", "test", "./a", "./b"]);
  });

  it("leaves text without placeholders unchanged, including glob braces", () => {
    expect(expandCommand(["tool", "{a,b}", "--x"], {})).toEqual([
      "tool",
      "{a,b}",
      "--x",
    ]);
  });

  it("fails validation for an unknown placeholder", () => {
    expectConfigError(
      () =>
        parseVerificationConfig(withProfile('      test: [node, "{unknown}"]')),
      /\{unknown\}/,
    );
  });

  it("fails validation when {packages} is embedded in a longer argument", () => {
    expectConfigError(
      () =>
        parseVerificationConfig(
          withProfile('      test: [node, "--p={packages}"]'),
        ),
      /\{packages\}/,
    );
  });

  it("fails expansion when a used placeholder has no value", () => {
    expectConfigError(() => expandCommand(["x", "{out}"], {}), /\{out\}/);
    expectConfigError(
      () => expandCommand(["x", "{packages}"], {}),
      /\{packages\}/,
    );
  });

  it("does not interpret substituted values again", () => {
    expect(
      expandCommand(["x", "{regex}", "{out}"], { regex: "{out}", out: "o" }),
    ).toEqual(["x", "{out}", "o"]);
  });
});

describe("profile resolution (AC-1, EC-2)", () => {
  function config(): ReturnType<typeof parseVerificationConfig> {
    return parseVerificationConfig(EXAMPLE);
  }

  it("uses the single detected profile", () => {
    const root = makeTempDir();
    write(root, "go.mod", "module example.com/m\n");
    const effective = resolveEffectiveConfig(config(), { cwd: root });
    expect(effective.profile).toBe("go");
    expect(effective.profile_config.sentinel).toBe("ErrNotImplemented");
  });

  it("falls back to default_profile when nothing is detected", () => {
    const root = makeTempDir();
    expect(resolveEffectiveConfig(config(), { cwd: root }).profile).toBe("ts");
  });

  it("lets default_profile win when two profiles are detected", () => {
    const root = makeTempDir();
    write(root, "go.mod", "module m\n");
    write(root, "integrations/specsmd/package.json", "{}");
    expect(resolveEffectiveConfig(config(), { cwd: root }).profile).toBe("ts");
  });

  it("exits 5 when two profiles are detected and there is no default_profile", () => {
    const root = makeTempDir();
    write(root, "go.mod", "module m\n");
    write(root, "integrations/specsmd/package.json", "{}");
    const noDefault = parseVerificationConfig(
      EXAMPLE.replace("default_profile: ts\n", ""),
    );
    expectConfigError(
      () => resolveEffectiveConfig(noDefault, { cwd: root }),
      /go.*ts|ts.*go/s,
    );
  });

  it("exits 5 when nothing is detected and there is no default_profile", () => {
    const root = makeTempDir();
    const noDefault = parseVerificationConfig(
      EXAMPLE.replace("default_profile: ts\n", ""),
    );
    expectConfigError(
      () => resolveEffectiveConfig(noDefault, { cwd: root }),
      /profile/,
    );
  });

  it("requires all detect files to exist", () => {
    const root = makeTempDir();
    const yaml = EXAMPLE.replace(
      "detect: [go.mod]",
      "detect: [go.mod, go.sum]",
    );
    write(root, "go.mod", "module m\n");
    expect(
      resolveEffectiveConfig(parseVerificationConfig(yaml), { cwd: root })
        .profile,
    ).toBe("ts");
  });
});

describe("bolt overrides (AC-2)", () => {
  const root = (): string => makeTempDir();

  it("merges nested sections over project values", () => {
    const effective = resolveEffectiveConfig(parseVerificationConfig(EXAMPLE), {
      cwd: root(),
      override: {
        loop: { max_fix_passes: 5 },
        thresholds: { changed_line_coverage: 0.9 },
        mutation: { mode: "gate" },
      },
    });
    expect(loopOf(effective)["max_fix_passes"]).toBe(5);
    expect(effective.loop.max_fix_attempts).toBe(2);
    expect(effective.thresholds.changed_line_coverage).toBe(0.9);
    expect(effective.thresholds.changed_branch_coverage).toBe(0.75);
    expect(effective.mutation.mode).toBe("gate");
  });

  it("accepts the flat shorthands of design 4.4 and 4.10", () => {
    const effective = resolveEffectiveConfig(parseVerificationConfig(EXAMPLE), {
      cwd: root(),
      override: {
        profile: "go",
        max_fix_attempts: 4,
        stability_runs: 5,
        changed_line_coverage: 0.5,
        checkpoints: { implement: "human" },
        test_globs: ["**/*_test.go"],
        production_globs: ["internal/**/*.go"],
        stub_files: ["internal/x/stub.go"],
      },
    });
    expect(effective.profile).toBe("go");
    expect(effective.loop.max_fix_attempts).toBe(4);
    expect(effective.thresholds.stability_runs).toBe(5);
    expect(effective.thresholds.changed_line_coverage).toBe(0.5);
    expect(effective.checkpoints.implement).toBe("human");
    expect(effective.profile_config.test_globs).toEqual(["**/*_test.go"]);
    expect(effective.profile_config.production_globs).toEqual([
      "internal/**/*.go",
    ]);
    expect(effective.stub_files).toEqual(["internal/x/stub.go"]);
  });

  it("makes an explicit override profile win over detection", () => {
    const dir = root();
    write(dir, "integrations/specsmd/package.json", "{}");
    const effective = resolveEffectiveConfig(parseVerificationConfig(EXAMPLE), {
      cwd: dir,
      override: { profile: "go" },
    });
    expect(effective.profile).toBe("go");
  });

  it("rejects unknown override keys, unknown profiles and invalid values with exit 5", () => {
    const base = parseVerificationConfig(EXAMPLE);
    expectConfigError(
      () =>
        resolveEffectiveConfig(base, { cwd: root(), override: { bogus: 1 } }),
      /bogus/,
    );
    expectConfigError(
      () =>
        resolveEffectiveConfig(base, {
          cwd: root(),
          override: { profile: "rust" },
        }),
      /rust/,
    );
    expectConfigError(
      () =>
        resolveEffectiveConfig(base, {
          cwd: root(),
          override: { changed_line_coverage: 3 },
        }),
      /changed_line_coverage/,
    );
    expectConfigError(
      () => resolveEffectiveConfig(base, { cwd: root(), override: "text" }),
      /override/,
    );
  });

  it("does not mutate the project config", () => {
    const base = parseVerificationConfig(EXAMPLE);
    const before = JSON.stringify(base);
    resolveEffectiveConfig(base, {
      cwd: root(),
      override: { loop: { max_fix_attempts: 9 } },
    });
    expect(JSON.stringify(base)).toBe(before);
  });

  it("produces a reproducible snapshot that parses back to the same value", () => {
    const options = { cwd: root(), override: { max_fix_attempts: 4 } };
    const first = snapshotConfig(
      resolveEffectiveConfig(parseVerificationConfig(EXAMPLE), options),
    );
    const second = snapshotConfig(
      resolveEffectiveConfig(parseVerificationConfig(EXAMPLE), options),
    );
    expect(second).toBe(first);
    expect(first.endsWith("\n")).toBe(true);
    const parsed = parseSnapshot(first);
    expect(snapshotConfig(parsed)).toBe(first);
    expect(parsed.loop.max_fix_attempts).toBe(4);
  });

  it("sorts snapshot keys", () => {
    const text = snapshotConfig(makeEffective());
    const keys = Object.keys(JSON.parse(text) as Record<string, unknown>);
    expect(keys).toEqual([...keys].sort());
  });

  it("rejects an invalid snapshot", () => {
    expectConfigError(() => parseSnapshot("{not json"), /snapshot/);
    expectConfigError(() => parseSnapshot('{"schema":"x"}'), /snapshot/);
  });
});

describe("loadEffectiveConfig", () => {
  it("reads memory-bank/verification.yaml and the verification frontmatter of bolt.md", async () => {
    const dir = makeTempDir();
    write(dir, "memory-bank/verification.yaml", EXAMPLE);
    write(
      dir,
      "memory-bank/bolts/b1/bolt.md",
      "---\nid: b1\nverification:\n  max_fix_attempts: 5\n---\n# Bolt\n",
    );
    const effective = await loadEffectiveConfig({
      cwd: dir,
      bolt: "b1",
      requireSelection: false,
    });
    expect(effective.loop.max_fix_attempts).toBe(5);
    expect(effective.profile).toBe("ts");
  });

  it("works without an override block", async () => {
    const dir = makeTempDir();
    write(dir, "memory-bank/verification.yaml", EXAMPLE);
    write(dir, "memory-bank/bolts/b2/bolt.md", "---\nid: b2\n---\n");
    expect(
      loopOf(
        await loadEffectiveConfig({
          cwd: dir,
          bolt: "b2",
          requireSelection: false,
        }),
      )["max_fix_passes"],
    ).toBe(1);
  });

  it("fails with exit 5 when the bolt file is missing", async () => {
    const dir = makeTempDir();
    write(dir, "memory-bank/verification.yaml", EXAMPLE);
    await expect(
      loadEffectiveConfig({ cwd: dir, bolt: "nope" }),
    ).rejects.toMatchObject({
      exitCode: GATE_EXIT.CONFIG,
    });
  });

  it("honors an explicit configPath", async () => {
    const dir = makeTempDir();
    write(dir, "custom.yaml", EXAMPLE);
    write(dir, "memory-bank/bolts/b3/bolt.md", "---\nid: b3\n---\n");
    const effective = await loadEffectiveConfig({
      cwd: dir,
      bolt: "b3",
      configPath: join(dir, "custom.yaml"),
      requireSelection: false,
    });
    expect(effective.profile).toBe("ts");
  });
});

describe("preflightTools (AC-5)", () => {
  it("passes when every configured program exists", () => {
    expect(() => {
      preflightTools(makeEffective(), ["test"]);
    }).not.toThrow();
  });

  it("exits 5 naming the command and the program when a tool is not installed", () => {
    const effective = makeEffective({
      profile_config: {
        ...makeEffective().profile_config,
        commands: {
          ...makeEffective().profile_config.commands,
          lint: ["definitely-not-installed-tool", "run"],
        },
      },
    });
    expectConfigError(() => {
      preflightTools(effective, ["test", "lint"]);
    }, /definitely-not-installed-tool/);
    expectConfigError(() => {
      preflightTools(effective, ["lint"]);
    }, /lint/);
  });

  it("skips commands that are not configured", () => {
    expect(() => {
      preflightTools(makeEffective(), ["lint", "coverage", "mutation"]);
    }).not.toThrow();
  });

  it("searches the given PATH only", () => {
    const dir = makeTempDir();
    expectConfigError(() => {
      preflightTools(
        makeEffective({
          profile_config: {
            ...makeEffective().profile_config,
            commands: {
              ...makeEffective().profile_config.commands,
              lint: ["sh", "-c", "true"],
            },
          },
        }),
        ["lint"],
        { pathEnv: dir },
      );
    }, /sh/);
  });

  it("accepts a program given by path", () => {
    expect(() => {
      preflightTools(makeEffective(), ["test"], { pathEnv: "" });
    }).not.toThrow();
  });

  it("requires a mutation command in gate mode", () => {
    expectConfigError(() => {
      preflightTools(makeEffective({ mutation: { mode: "gate" } }), [
        "mutation",
      ]);
    }, /mutation/);
  });
});
