// EN: Tests of the verifier keys of the verification config (stories custom-verifier-registry AC-1, AC-5 and
// EN: verifier-selection AC-2, AC-3, AC-4): registry validation, default and required roles, selection and snapshot.
// RU: Тесты ключей верификаторов конфигурации проверки (истории custom-verifier-registry AC-1, AC-5 и verifier-selection
// RU: AC-2, AC-3, AC-4): проверка реестра, роли по умолчанию и обязательные, выбор и снимок.
import { describe, expect, it } from "vitest";
import { stringify } from "yaml";
import { checkSchema, readSchema } from "./test-helpers.js";
import { projectConfig } from "../loop/test-helpers.js";
import {
  ConfigError,
  parseSnapshot,
  parseVerificationConfig,
  resolveEffectiveConfig,
  snapshotConfig,
} from "./config.js";

const PERF = {
  id: "performance",
  agent: "aidlc-performance-reviewer",
  description: "Performance review",
};
const BUILTINS = ["security", "functional", "edge-case"];

function config(extra: Record<string, unknown> = {}) {
  return parseVerificationConfig(stringify({ ...projectConfig(), ...extra }));
}

const SELECTOR = "Test Developer";

function effective(
  extra: Record<string, unknown> = {},
  override: Record<string, unknown> = { profile: "ts", roles: BUILTINS },
) {
  return resolveEffectiveConfig(config(extra), {
    cwd: process.cwd(),
    override: { roles_selected_by: SELECTOR, ...override },
  });
}

function refusal(action: () => unknown): string {
  try {
    action();
  } catch (error) {
    expect(error).toBeInstanceOf(ConfigError);
    return (error as Error).message;
  }
  throw new Error("expected ConfigError");
}

describe("verifiers of the project config (custom-verifier-registry AC-1, AC-5)", () => {
  it("without the keys the config yields the built-in roles and required security", () => {
    const parsed = config();
    expect(parsed.verifiers).toEqual([]);
    expect(parsed.default_roles).toEqual(BUILTINS);
    expect(parsed.required_roles).toEqual(["security"]);
  });

  it("accepts a custom entry", () => {
    expect(config({ verifiers: [PERF] }).verifiers).toEqual([PERF]);
  });

  it("refuses a built-in id, a duplicate and a bad id with the path named", () => {
    const message = refusal(() =>
      config({
        verifiers: [
          { ...PERF, id: "security" },
          PERF,
          { ...PERF, id: "Bad_Id", agent: "aidlc-x" },
        ],
      }),
    );
    expect(message).toMatch(/verifiers\[0\]\.id: "security" is a built-in/);
    expect(message).toMatch(/verifiers\[2\]\.id: must be a kebab-case id/);
  });

  it("refuses default_roles and required_roles that name an unregistered role", () => {
    expect(refusal(() => config({ default_roles: ["security", "x"] }))).toMatch(
      /default_roles: role "x" is not registered/,
    );
    expect(refusal(() => config({ required_roles: ["x"] }))).toMatch(
      /required_roles: role "x" is not registered/,
    );
  });

  it("accepts a registered custom role in default_roles and required_roles", () => {
    const parsed = config({
      verifiers: [PERF],
      default_roles: ["performance", "security"],
      required_roles: ["security", "performance"],
    });
    expect(parsed.default_roles).toEqual(["security", "performance"]);
    expect(parsed.required_roles).toEqual(["security", "performance"]);
  });

  it("verification-config.schema.json accepts the new keys", () => {
    const schema = readSchema("verification-config");
    const value = {
      ...projectConfig(),
      verifiers: [PERF],
      default_roles: ["security"],
      required_roles: ["security"],
    };
    expect(checkSchema(schema, value)).toEqual([]);
    expect(
      checkSchema(schema, { ...value, verifiers: [{ id: "Bad" }] }).length,
    ).toBeGreaterThan(0);
  });
});

describe("role selection (verifier-selection AC-1..AC-4)", () => {
  it("init-refuses-unselected-roles AC-4 refuses a bolt without roles whatever default_roles says", () => {
    expect(
      refusal(() =>
        effective({ default_roles: ["security"] }, { profile: "ts" }),
      ),
    ).toMatch(/verification\.roles: missing[\s\S]*bolt planning/);
  });

  it("init-refuses-unselected-roles AC-5 without requireSelection accepts the key, a bolt without roles, and still validates present roles", () => {
    const load = (override: Record<string, unknown>) =>
      resolveEffectiveConfig(config(), {
        cwd: process.cwd(),
        override,
        requireSelection: false,
      });
    expect(load({ profile: "ts" }).verifiers).toBeUndefined();
    expect(
      load({ profile: "ts", roles: BUILTINS, roles_selected_by: SELECTOR })
        .verifiers?.roles,
    ).toEqual(BUILTINS);
    expect(refusal(() => load({ profile: "ts", roles: ["ghost"] }))).toMatch(
      /role "ghost" is not registered/,
    );
  });

  it("selection-recorded-in-state AC-1 the snapshot records the selector", () => {
    const snapshot = effective();
    expect(snapshot.verifiers).toEqual({
      custom: [],
      roles: BUILTINS,
      roles_selected_by: SELECTOR,
    });
    expect(parseSnapshot(snapshotConfig(snapshot)).verifiers).toEqual(
      snapshot.verifiers,
    );
  });

  it("selection-recorded-in-state AC-3 reads a snapshot without the selector and refuses an empty one", () => {
    const base = effective();
    const verifiers = { custom: [], roles: BUILTINS };
    expect(
      parseSnapshot(JSON.stringify({ ...base, verifiers })).verifiers,
    ).toEqual(verifiers);
    expect(() =>
      parseSnapshot(
        JSON.stringify({
          ...base,
          verifiers: { ...verifiers, roles_selected_by: "" },
        }),
      ),
    ).toThrow(ConfigError);
  });

  it("takes verification.roles of the bolt in canonical order (AC-1)", () => {
    const snapshot = effective(
      { verifiers: [PERF] },
      { profile: "ts", roles: ["performance", "functional", "security"] },
    );
    expect(snapshot.verifiers).toEqual({
      custom: [PERF],
      roles: ["security", "functional", "performance"],
      roles_selected_by: SELECTOR,
    });
  });

  it("refuses an empty selection (AC-3)", () => {
    expect(refusal(() => effective({}, { profile: "ts", roles: [] }))).toMatch(
      /verifier selection refused[\s\S]*roles: must not be empty/,
    );
  });

  it("refuses an unregistered role and names it (AC-3)", () => {
    expect(
      refusal(() =>
        effective({}, { profile: "ts", roles: ["security", "performance"] }),
      ),
    ).toMatch(/role "performance" is not registered/);
  });

  it("refuses a selection that omits a required role and names it (AC-3)", () => {
    expect(
      refusal(() => effective({}, { profile: "ts", roles: ["functional"] })),
    ).toMatch(/required role "security" is missing/);
    expect(
      refusal(() =>
        effective(
          { verifiers: [PERF], required_roles: ["security", "performance"] },
          { profile: "ts", roles: ["security"] },
        ),
      ),
    ).toMatch(/required role "performance" is missing/);
  });

  it("the snapshot restores to the same selection and ignores later config changes (AC-4)", () => {
    const first = effective(
      { verifiers: [PERF] },
      { profile: "ts", roles: ["security", "performance"] },
    );
    const text = snapshotConfig(first);
    const restored = parseSnapshot(text);
    expect(restored.verifiers).toEqual(first.verifiers);
    expect(snapshotConfig(restored)).toBe(text);
    // EN: A changed project config does not touch the stored snapshot.
    // RU: Измененная конфигурация проекта не затрагивает сохраненный снимок.
    effective({ default_roles: ["functional", "security"] });
    expect(parseSnapshot(text).verifiers?.roles).toEqual([
      "security",
      "performance",
    ]);
  });

  it("a snapshot written before the registry has no verifiers", () => {
    const legacy: Record<string, unknown> = { ...effective() };
    delete legacy["verifiers"];
    const restored = parseSnapshot(JSON.stringify(legacy));
    expect(restored.verifiers).toBeUndefined();
  });

  it("refuses a snapshot whose roles are not registered or empty", () => {
    const base = effective();
    for (const roles of [["ghost"], []]) {
      expect(() =>
        parseSnapshot(
          JSON.stringify({ ...base, verifiers: { custom: [], roles } }),
        ),
      ).toThrow(ConfigError);
    }
  });
});
