// EN: Story project-verification-config: `memory-bank/verification.yaml` is valid, its profiles follow the standards and
// EN: its defaults equal design 4.15 with the answers of the human review.
// RU: История project-verification-config: `memory-bank/verification.yaml` корректен, профили следуют стандартам, а
// RU: значения по умолчанию равны дизайну 4.15 с учетом ответов человеческого ревью.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { globMatchAny } from "../../src/shared/glob.js";
import {
  parseVerificationConfig,
  resolveEffectiveConfig,
} from "../../src/gate/tests/config.js";
import {
  cleanupTempDirs,
  makeTempDir,
  writeFiles,
} from "../../src/shared/test-helpers.js";
import { VERIFICATION_PATH } from "./harness.js";

afterEach(cleanupTempDirs);

const text = readFileSync(VERIFICATION_PATH, "utf8");
interface RawProfile {
  detect: string[];
  production_globs: string[];
  test_globs: string[];
  commands: Record<string, string[] | null>;
  report_format: string;
  coverage_format: string;
  sentinel: string;
}

interface RawConfig {
  default_profile: string;
  profiles: { go: RawProfile; ts: RawProfile };
  [section: string]: unknown;
}

const raw = parse(text) as RawConfig;

describe("project verification config", () => {
  it("passes aidlc-verification/v1 validation (AC-1)", () => {
    const config = parseVerificationConfig(text);
    expect(config.schema).toBe("aidlc-verification/v1");
    expect(Object.keys(config.profiles).sort()).toEqual(["go", "ts"]);
  });

  it("go profile follows the coding standards: go test -json -race and golangci-lint run (AC-3)", () => {
    const go = raw.profiles.go;
    expect(go.commands.test).toEqual(["go", "test", "-json", "-race", "./..."]);
    expect(go.commands.lint).toEqual(["golangci-lint", "run"]);
    expect(go.commands.build).toEqual(["go", "build", "./..."]);
    expect(go.report_format).toBe("go-test-json");
    expect(go.coverage_format).toBe("go-coverprofile");
    expect(go.sentinel).toBe("ErrNotImplemented");
    expect(go.detect).toEqual(["go.mod"]);
  });

  it("ts profile uses the workspace toolchain with machine-readable reports", () => {
    const ts = raw.profiles.ts;
    expect(ts.commands.test).toEqual([
      "npx",
      "vitest",
      "run",
      "--reporter=json",
      "--outputFile={out}",
    ]);
    expect(ts.report_format).toBe("vitest-json");
    expect(ts.coverage_format).toBe("lcov");
    expect(ts.sentinel).toBe("NotImplementedError");
    expect(ts.production_globs).toEqual(["integrations/specsmd/src/**/*.ts"]);
    expect(ts.test_globs).toEqual([
      "integrations/specsmd/**/*.test.ts",
      "integrations/specsmd/testdata/**",
      "integrations/specsmd/**/test-helpers.*",
      "integrations/specsmd/test/**",
      "integrations/specsmd/vitest.config.*",
    ]);
  });

  // EN: Story test-support-locked-globs: helpers, harnesses and runner config are locked like tests.
  // RU: История test-support-locked-globs: хелперы, обвязки и конфигурация запуска блокируются как тесты.
  it.each([
    "integrations/specsmd/src/hook/test-helpers.ts",
    "integrations/specsmd/src/gate/tests/test-helpers.ts",
    "integrations/specsmd/test/e2e/harness.ts",
    "integrations/specsmd/test/e2e/clean-pass.test.ts",
    "integrations/specsmd/vitest.config.ts",
    "integrations/specsmd/testdata/verification-gates-hooks/a.json",
  ])("ts profile locks %s", (path) => {
    const config = parseVerificationConfig(text);
    expect(globMatchAny(config.profiles["ts"]?.test_globs ?? [], path)).toBe(
      true,
    );
  });

  it.each([
    "integrations/specsmd/src/gate/tests/green.ts",
    "integrations/specsmd/src/hook/bash-rules.ts",
    "integrations/specsmd/src/shared/latest.ts",
    "integrations/specsmd/package.json",
  ])("ts profile does not lock the production file %s", (path) => {
    const config = parseVerificationConfig(text);
    expect(globMatchAny(config.profiles["ts"]?.test_globs ?? [], path)).toBe(
      false,
    );
  });

  it.each([
    "internal/x/x_test.go",
    "internal/x/testdata/a.json",
    "pkg/y/testutil/helper.go",
    "pkg/y/testhelpers/helper.go",
  ])("go profile locks %s", (path) => {
    const config = parseVerificationConfig(text);
    expect(globMatchAny(config.profiles["go"]?.test_globs ?? [], path)).toBe(
      true,
    );
  });

  it("go profile does not lock a production file", () => {
    const config = parseVerificationConfig(text);
    expect(
      globMatchAny(config.profiles["go"]?.test_globs ?? [], "internal/x/x.go"),
    ).toBe(false);
  });

  it("loop limits equal the design defaults, answers recorded in a comment (AC-4)", () => {
    expect(raw["loop"]).toEqual({
      max_fix_passes: 1,
      max_red_attempts: 3,
      max_green_attempts: 3,
      max_fix_attempts: 2,
      max_parallel_refuters: 4,
      refuter_votes: { default: 1, security_high: 3 },
    });
    expect(raw["thresholds"]).toEqual({
      changed_line_coverage: 0.2,
      changed_branch_coverage: 0.2,
      stability_runs: 3,
    });
    expect(raw["blocking"]).toEqual({
      severities: ["critical", "high"],
      min_confidence: 0.7,
    });
    expect(raw["checkpoints"]).toEqual({ implement: "auto" });
    expect(text).toMatch(/#.*Q1.*Q5/s);
  });

  it("mutation is advisory with no command, and the default profile is ts without a Go module (EC)", () => {
    expect(raw["mutation"]).toEqual({ mode: "advisory" });
    expect(raw.profiles.go.commands.mutation).toBeNull();
    expect(raw.profiles.ts.commands.mutation).toBeNull();
    expect(raw.default_profile).toBe("ts");
  });

  it("excludes the volume-based denial of service category from security findings", () => {
    expect(raw["exclusions"]).toEqual([
      { id: "dos-volume", role: "security", category: "^(dos|rate-limit)" },
    ]);
  });

  it("resolves to ts with or without the package manifest and when both stacks are present (EC)", () => {
    const config = parseVerificationConfig(text);
    const resolve = (files: Record<string, string>): string => {
      const cwd = makeTempDir();
      writeFiles(cwd, files);
      return resolveEffectiveConfig(config, { cwd, requireSelection: false })
        .profile;
    };
    expect(resolve({ "integrations/specsmd/package.json": "{}\n" })).toBe("ts");
    expect(resolve({ "README.md": "x\n" })).toBe("ts");
    expect(
      resolve({
        "go.mod": "module x\n",
        "integrations/specsmd/package.json": "{}\n",
      }),
    ).toBe("ts");
    expect(resolve({ "go.mod": "module x\n" })).toBe("go");
  });
});
