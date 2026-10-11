// EN: Tests of story build-and-validate-branch-names (AC-1..AC-5): building, length limit and classification.
// RU: Тесты истории build-and-validate-branch-names (AC-1..AC-5): построение, ограничение длины и классификация.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DEFAULT_GIT_CONFIG, type GitConfig } from "../config/config.js";
import {
  buildBranchName,
  classifyBranchName,
  worktreeDirName,
  type Stage,
} from "./branch-names.js";

// EN: The relevant defaults spelled out, independent of the default table checked by git-config-schema.
// RU: Нужные значения по умолчанию заданы явно, независимо от таблицы из git-config-schema.
function configWith(overrides: Partial<GitConfig> = {}): GitConfig {
  return {
    ...DEFAULT_GIT_CONFIG,
    base_branch: "dev",
    protected_branches: ["main", "dev"],
    remote: "origin",
    name_max_length: 120,
    ...overrides,
  };
}

const CONFIG = configWith();

function thrown(action: () => unknown): Error & { exitCode?: number } {
  try {
    action();
  } catch (error) {
    return error as Error & { exitCode?: number };
  }
  throw new Error("expected an error");
}

const slugArb = fc
  .tuple(
    fc.stringMatching(/^[a-z][a-z0-9]{0,6}$/),
    fc.array(fc.stringMatching(/^[a-z0-9]{1,5}$/), { maxLength: 2 }),
  )
  .map(([head, rest]) => [head, ...rest].join("-"))
  .filter((slug) => !/-[0-9a-f]{8}$/.test(slug));
const hashArb = fc.stringMatching(/^[0-9a-f]{8}$/);
const typeArb = fc.constantFrom("feature", "fix");
const stageArb = fc.constantFrom<Stage>(
  "inception",
  "construction",
  "operations",
);

interface Parts {
  readonly type: string;
  readonly name: string;
  readonly stage: Stage;
  readonly intentSlug: string;
  readonly hash: string;
  readonly unit: string;
  readonly slug: string;
}

const partsArb: fc.Arbitrary<Parts> = fc.record({
  type: typeArb,
  name: slugArb,
  stage: stageArb,
  intentSlug: slugArb,
  hash: hashArb,
  unit: slugArb,
  slug: slugArb,
});

// EN: Expected name composed from FR-4, used as the oracle of the properties.
// RU: Ожидаемое имя по FR-4, используемое как эталон в свойствах.
function expectedName(parts: Parts): string {
  const topic = `${parts.type}/${parts.name}`;
  const intent = `${parts.intentSlug}-${parts.hash}`;
  return parts.stage === "construction"
    ? `${topic}--construction--${parts.unit}-${parts.slug}--${intent}`
    : `${topic}--${parts.stage}--${intent}`;
}

function specOf(parts: Parts) {
  const intent = `${parts.intentSlug}-${parts.hash}`;
  return {
    topic: `${parts.type}/${parts.name}`,
    stage: parts.stage,
    intent,
    ...(parts.stage === "construction"
      ? { bolt: `${parts.unit}-${parts.slug}-${parts.hash}` }
      : {}),
  };
}

describe("buildBranchName", () => {
  it("build-and-validate-branch-names AC-1 the construction name of bolt git-cli-naming-87d7fac1", () => {
    expect(
      buildBranchName(
        {
          topic: "feature/git-workflow",
          stage: "construction",
          intent: "git-workflow-87d7fac1",
          bolt: "git-cli-naming-87d7fac1",
        },
        CONFIG,
      ),
    ).toBe(
      "feature/git-workflow--construction--git-cli-naming--git-workflow-87d7fac1",
    );
  });

  it("build-and-validate-branch-names AC-1 the worktree directory of the git provider replaces / with -", () => {
    expect(
      worktreeDirName(
        "feature/git-workflow--construction--git-cli-naming--git-workflow-87d7fac1",
      ),
    ).toBe(
      "feature-git-workflow--construction--git-cli-naming--git-workflow-87d7fac1",
    );
  });

  it.each([
    {
      stage: "inception" as const,
      expected: "feature/git-workflow--inception--git-workflow-87d7fac1",
    },
    {
      stage: "operations" as const,
      expected: "feature/git-workflow--operations--git-workflow-87d7fac1",
    },
  ])(
    "build-and-validate-branch-names AC-2 the $stage name is <topic>--$stage--<intent-id>",
    ({ stage, expected }) => {
      expect(
        buildBranchName(
          {
            topic: "feature/git-workflow",
            stage,
            intent: "git-workflow-87d7fac1",
          },
          CONFIG,
        ),
      ).toBe(expected);
    },
  );

  it("build-and-validate-branch-names AC-1 property: classifying a built name returns kind work with the same parts and the hash once at the end", () => {
    const config = configWith({ name_max_length: 1000 });
    fc.assert(
      fc.property(partsArb, (parts) => {
        fc.pre(
          ![parts.name, parts.intentSlug, parts.unit, parts.slug].some((part) =>
            part.includes(parts.hash),
          ),
        );
        const spec = specOf(parts);
        const name = buildBranchName(spec, config);
        expect(name).toBe(expectedName(parts));
        expect(name.endsWith(parts.hash)).toBe(true);
        expect(name.split(parts.hash)).toHaveLength(2);
        const classified = classifyBranchName(name, config);
        expect(classified).toMatchObject({
          kind: "work",
          topic: spec.topic,
          stage: parts.stage,
          intent: spec.intent,
        });
        if (parts.stage === "construction") {
          expect(classified.segment).toBe(`${parts.unit}-${parts.slug}`);
        }
      }),
      { numRuns: 300, includeErrorInReport: true },
    );
  });

  it.each([
    {
      label: "of a legacy intent",
      intent: "verification-agents",
      bolt: "verifier-agents-tuning",
      expected:
        "feature/v--construction--verifier-agents-tuning--verification-agents",
    },
    {
      label: "without the hash of a hashed intent",
      intent: "git-workflow-87d7fac1",
      bolt: "git-cli-naming",
      expected:
        "feature/v--construction--git-cli-naming--git-workflow-87d7fac1",
    },
  ])(
    "build-and-validate-branch-names AC-3 a legacy bolt id $label is the full segment",
    ({ intent, bolt, expected }) => {
      expect(
        buildBranchName(
          { topic: "feature/v", stage: "construction", intent, bolt },
          CONFIG,
        ),
      ).toBe(expected);
    },
  );

  it("build-and-validate-branch-names AC-4 a name one character over name_max_length is refused with exit 3 naming the ids", () => {
    const spec = {
      topic: "feature/t",
      stage: "construction" as const,
      intent: "alpha-1a2b3c4d",
      bolt: "core-naming-1a2b3c4d",
    };
    const full = "feature/t--construction--core-naming--alpha-1a2b3c4d";
    expect(
      buildBranchName(spec, configWith({ name_max_length: full.length })),
    ).toBe(full);
    const error = thrown(() =>
      buildBranchName(spec, configWith({ name_max_length: full.length - 1 })),
    );
    expect(error.exitCode).toBe(3);
    expect(error.message).toContain("alpha-1a2b3c4d");
    expect(error.message).toContain("core-naming");
  });

  it("build-and-validate-branch-names AC-4 the default limit of 120 refuses a long inception name without truncating it", () => {
    const intent = `${"long-intent-name-".repeat(7)}x-1a2b3c4d`;
    const spec = {
      topic: "feature/long-topic",
      stage: "inception" as const,
      intent,
    };
    expect(`feature/long-topic--inception--${intent}`.length).toBeGreaterThan(
      120,
    );
    const error = thrown(() => buildBranchName(spec, CONFIG));
    expect(error.exitCode).toBe(3);
    expect(error.message).toContain(intent);
  });

  it("build-and-validate-branch-names AC-4 property: a name over the limit is refused and no returned name exceeds the limit", () => {
    fc.assert(
      fc.property(
        partsArb,
        fc.integer({ min: 20, max: 90 }),
        (parts, limit) => {
          const config = configWith({ name_max_length: limit });
          const expected = expectedName(parts);
          let name: string | undefined;
          let error: (Error & { exitCode?: number }) | undefined;
          try {
            name = buildBranchName(specOf(parts), config);
          } catch (caught) {
            error = caught as Error & { exitCode?: number };
          }
          if (expected.length > limit) {
            expect(name).toBeUndefined();
            expect(error?.exitCode).toBe(3);
          } else {
            expect(error).toBeUndefined();
            expect(name).toBe(expected);
          }
          if (name !== undefined) {
            expect(name.length).toBeLessThanOrEqual(limit);
          }
        },
      ),
      { numRuns: 300, includeErrorInReport: true },
    );
  });
});

describe("classifyBranchName", () => {
  it.each([
    { name: "main", kind: "protected" },
    { name: "dev", kind: "protected" },
    { name: "feature/x", kind: "topic" },
    { name: "fix/memory-ttl", kind: "topic" },
    { name: "feature/x--construction--a--b-87d7fac1", kind: "work" },
    { name: "feature/x--inception--b-87d7fac1", kind: "work" },
    { name: "release/1.2.0", kind: "release" },
    { name: "hotfix/broken-login", kind: "hotfix" },
    { name: "foo/x", kind: "invalid" },
    { name: "feature/X", kind: "invalid" },
    { name: "feature/x--build--y", kind: "invalid" },
    { name: "release/next", kind: "invalid" },
    { name: "hotfix/Broken", kind: "invalid" },
    { name: "feature/x--construction--a", kind: "invalid" },
    { name: "feature", kind: "invalid" },
    { name: "", kind: "invalid" },
  ])(
    "build-and-validate-branch-names AC-5 $name is classified as $kind",
    ({ name, kind }) => {
      expect(classifyBranchName(name, CONFIG).kind).toBe(kind);
    },
  );

  it("build-and-validate-branch-names AC-5 a work name is split into topic, stage, bolt segment and intent", () => {
    expect(
      classifyBranchName("feature/x--construction--a--b-87d7fac1", CONFIG),
    ).toMatchObject({
      kind: "work",
      topic: "feature/x",
      stage: "construction",
      segment: "a",
      intent: "b-87d7fac1",
    });
  });

  it("build-and-validate-branch-names AC-5 protected names come from protected_branches", () => {
    const config = configWith({ protected_branches: ["trunk"] });
    expect(classifyBranchName("trunk", config).kind).toBe("protected");
    expect(classifyBranchName("main", config).kind).toBe("invalid");
  });
});
