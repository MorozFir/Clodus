// EN: Tests of the single-round settings of the verification config (review-mode-removal AC-3, running-bolt-snapshot
// EN: AC-2, plan design decisions 1 and 2): `loop.max_fix_passes` replaces the round limits, the removed keys and the
// EN: `review` key of `bolt.md` fail with named errors, a new snapshot carries `loop.rule_version: 2`, and a legacy
// EN: snapshot is parsed unchanged.
// RU: Тесты настроек единственного раунда в конфигурации проверки (review-mode-removal AC-3, running-bolt-snapshot
// RU: AC-2, проектные решения 1 и 2 плана): `loop.max_fix_passes` заменяет лимиты раундов, удаленные ключи и ключ
// RU: `review` в `bolt.md` дают именованные ошибки, новый снимок несет `loop.rule_version: 2`, а снимок прежнего вида
// RU: разбирается без изменений.
import { afterEach, describe, expect, it } from "vitest";
import { stringify } from "yaml";
import {
  cleanupTempDirs,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  ConfigError,
  loadEffectiveConfig,
  parseSnapshot,
  parseVerificationConfig,
  resolveEffectiveConfig,
  snapshotConfig,
} from "../tests/config.js";
import { checkSchema, readSchema } from "../tests/test-helpers.js";
import type { EffectiveConfig } from "../tests/types.js";
import {
  legacyStateFixture,
  projectConfig,
  type Loose,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const BOLT = "demo-bolt";
const REMOVED = ["max_rounds", "max_extra_rounds"] as const;

// EN: The error thrown by `action`, or `undefined` when it returns.
// RU: Ошибка, брошенная `action`, либо `undefined`, если он завершился.
function errorOf(action: () => unknown): unknown {
  try {
    action();
    return undefined;
  } catch (error) {
    return error;
  }
}

async function asyncErrorOf(action: () => Promise<unknown>): Promise<unknown> {
  try {
    await action();
    return undefined;
  } catch (error) {
    return error;
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function expectRemovedKey(error: unknown, key: string, label: string): void {
  expect(error, label).toBeInstanceOf(ConfigError);
  const message = messageOf(error);
  expect(message, label).toContain(`loop.${key}`);
  expect(message, label).toMatch(/removed/i);
  expect(message, label).toContain("loop.max_fix_passes");
}

function configText(loop?: Record<string, unknown>): string {
  return stringify(projectConfig(loop));
}

function resolved(override?: unknown): EffectiveConfig {
  return resolveEffectiveConfig(parseVerificationConfig(configText()), {
    cwd: makeTempDir("aidlc-config-"),
    override: override ?? { profile: "ts" },
    requireSelection: false,
  });
}

// EN: A repository with the project config and a bolt file with the given frontmatter lines.
// RU: Репозиторий с конфигурацией проекта и файлом болта с заданными строками frontmatter.
function boltRepo(frontmatter: string): string {
  const root = makeTempDir("aidlc-config-");
  writeFiles(root, {
    "memory-bank/verification.yaml": configText(),
    [`memory-bank/bolts/${BOLT}/bolt.md`]: `---\nid: ${BOLT}\ntype: tdd-verified-construction-bolt\n${frontmatter}---\n\n# Bolt\n`,
  });
  return root;
}

describe("review-mode-removal AC-3 named errors for the removed keys", () => {
  it("review-mode-removal AC-3 verification.yaml with loop.max_rounds or loop.max_extra_rounds fails with a named error pointing to loop.max_fix_passes", () => {
    for (const key of REMOVED) {
      const error = errorOf(() =>
        parseVerificationConfig(configText({ [key]: 2 }), "verification.yaml"),
      );
      expectRemovedKey(error, key, key);
    }
  });

  it("review-mode-removal AC-3 the verification override of bolt.md with the removed keys fails with the same named error, also as top-level shorthand", async () => {
    for (const key of REMOVED) {
      for (const override of [{ loop: { [key]: 2 } }, { [key]: 2 }]) {
        const label = `${key} ${JSON.stringify(override)}`;
        expectRemovedKey(
          errorOf(() => resolved({ profile: "ts", ...override })),
          key,
          label,
        );
      }
      const root = boltRepo(`verification:\n  loop:\n    ${key}: 2\n`);
      expectRemovedKey(
        await asyncErrorOf(() =>
          loadEffectiveConfig({ cwd: root, bolt: BOLT }),
        ),
        key,
        `bolt.md ${key}`,
      );
    }
  });

  it("review-mode-removal AC-3 a top-level review key in bolt.md fails with a named error that says every bolt gets one review round and to delete the key", async () => {
    for (const value of ["end-of-bolt", "per-round"]) {
      const root = boltRepo(`review: ${value}\n`);

      const error = await asyncErrorOf(() =>
        loadEffectiveConfig({ cwd: root, bolt: BOLT }),
      );

      expect(error, value).toBeInstanceOf(ConfigError);
      const message = messageOf(error);
      expect(message, value).toContain("review");
      expect(message, value).toMatch(/one review round/i);
      expect(message, value).toMatch(/delete/i);
    }
    // EN: Without the key the same bolt loads.
    // RU: Без ключа тот же болт загружается.
    const clean = boltRepo("");
    const loaded = await loadEffectiveConfig({
      cwd: clean,
      bolt: BOLT,
      requireSelection: false,
    });
    expect(loaded.profile).toBe("ts");
  });

  it("review-mode-removal AC-3 loop.max_fix_passes defaults to 1, accepts integers from 1 and rule_version is not a user key", () => {
    const defaults = parseVerificationConfig(configText());
    expect((defaults.loop as unknown as Loose)["max_fix_passes"]).toBe(1);
    const two = parseVerificationConfig(configText({ max_fix_passes: 2 }));
    expect((two.loop as unknown as Loose)["max_fix_passes"]).toBe(2);
    for (const value of [0, -1, 1.5, "two"]) {
      const error = errorOf(() =>
        parseVerificationConfig(configText({ max_fix_passes: value })),
      );
      expect(error, String(value)).toBeInstanceOf(ConfigError);
      expect(messageOf(error), String(value)).toContain("max_fix_passes");
    }
    const userVersion = errorOf(() =>
      parseVerificationConfig(configText({ rule_version: 2 })),
    );
    expect(userVersion).toBeInstanceOf(ConfigError);
    expect(messageOf(userVersion)).toContain("rule_version");
  });

  it("review-mode-removal AC-3 the published schema accepts loop.max_fix_passes and rejects the removed keys", () => {
    const schema = readSchema("verification-config");
    expect(checkSchema(schema, projectConfig({ max_fix_passes: 1 }))).toEqual(
      [],
    );
    for (const key of REMOVED) {
      expect(
        checkSchema(schema, projectConfig({ [key]: 2 })).length,
        key,
      ).toBeGreaterThan(0);
    }
    expect(
      checkSchema(schema, projectConfig({ max_fix_passes: 0 })).length,
    ).toBeGreaterThan(0);
  });
});

describe("running-bolt-snapshot AC-2 the snapshot of a new bolt", () => {
  it("running-bolt-snapshot AC-2 a new effective config carries rule_version 2 and the single-round settings, and parseSnapshot keeps a legacy snapshot unchanged", () => {
    const config = resolved();
    const loop = config.loop as unknown as Loose;

    expect(loop["rule_version"]).toBe(2);
    expect(loop["max_fix_passes"]).toBe(1);
    expect(loop).not.toHaveProperty("max_rounds");
    expect(loop).not.toHaveProperty("max_extra_rounds");
    expect(parseSnapshot(snapshotConfig(config))).toEqual(config);

    // EN: A legacy snapshot keeps its round limits and gets no rule version.
    // RU: Снимок прежнего вида сохраняет лимиты раундов и не получает версию правила.
    const legacy = legacyStateFixture().config;
    const parsed = parseSnapshot(JSON.stringify(legacy));
    expect(parsed).toEqual(legacy);
    const legacyLoop = parsed.loop as unknown as Loose;
    expect(legacyLoop["max_rounds"]).toBe(3);
    expect(legacyLoop["max_extra_rounds"]).toBe(1);
    expect(legacyLoop).not.toHaveProperty("rule_version");
    expect(legacyLoop).not.toHaveProperty("max_fix_passes");
  });

  it("running-bolt-snapshot AC-2 a bolt.md override cannot set the rule version of the snapshot", () => {
    for (const override of [
      { profile: "ts", loop: { rule_version: 1 } },
      { profile: "ts", rule_version: 1 },
    ]) {
      const error = errorOf(() => resolved(override));
      expect(error, JSON.stringify(override)).toBeInstanceOf(ConfigError);
      expect(messageOf(error)).toContain("rule_version");
    }
    expect((resolved().loop as unknown as Loose)["rule_version"]).toBe(2);
  });
});
