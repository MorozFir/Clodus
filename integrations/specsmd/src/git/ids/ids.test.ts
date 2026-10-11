// EN: Tests of story generate-hashed-ids (AC-1..AC-5) for the functions and for `aidlc-git id new`.
// RU: Тесты истории generate-hashed-ids (AC-1..AC-5) для функций и для `aidlc-git id new`.
import fc from "fast-check";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeRepo,
  writeFiles,
} from "../../shared/test-helpers.js";
import { requirementsFor, runGitCli } from "../test-helpers.js";
import {
  boltSegment,
  newBoltId,
  newIntentId,
  parseIntentId,
  validateSlug,
} from "./ids.js";

const SLUG_RULE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// EN: Valid slugs: kebab-case segments, the first one starting with a letter (no ordinal prefix),
// EN: the last one not shaped like an 8-hex hash.
// RU: Корректные slug: сегменты kebab-case, первый начинается с буквы (без порядкового префикса),
// RU: последний не похож на 8-символьный hex-хеш.
const slugArb = fc
  .tuple(
    fc.stringMatching(/^[a-z][a-z0-9]{0,7}$/),
    fc.array(fc.stringMatching(/^[a-z0-9]{1,6}$/), { maxLength: 3 }),
  )
  .map(([head, rest]) => [head, ...rest].join("-"))
  .filter((slug) => !/-[0-9a-f]{8}$/.test(slug));

const hashArb = fc.stringMatching(/^[0-9a-f]{8}$/);

function thrown(action: () => unknown): Error & { exitCode?: number } {
  try {
    action();
  } catch (error) {
    return error as Error & { exitCode?: number };
  }
  throw new Error("expected an error");
}

async function rejected(
  action: () => Promise<unknown>,
): Promise<Error & { exitCode?: number }> {
  try {
    await action();
  } catch (error) {
    return error as Error & { exitCode?: number };
  }
  throw new Error("expected a rejection");
}

function idOut(out: string): string {
  return out.trim();
}

// EN: First line of stderr: the error message, before any usage text.
// RU: Первая строка stderr: сообщение об ошибке до текста справки.
function errorLine(err: string): string {
  return err.split("\n")[0] ?? "";
}

describe("ids without a repository", () => {
  afterEach(cleanupTempDirs);

  it("generate-hashed-ids AC-1 two intent ids for the same slug differ and match ^git-workflow-[0-9a-f]{8}$", () => {
    const first = newIntentId("git-workflow");
    const second = newIntentId("git-workflow");
    expect(first).toMatch(/^git-workflow-[0-9a-f]{8}$/);
    expect(second).toMatch(/^git-workflow-[0-9a-f]{8}$/);
    expect(first).not.toBe(second);
  });

  it("generate-hashed-ids AC-1 the hash is the lowercase hex of 4 random bytes", () => {
    const sizes: number[] = [];
    const id = newIntentId("git-workflow", (size) => {
      sizes.push(size);
      return Uint8Array.from([0x87, 0xd7, 0xfa, 0xc1]);
    });
    expect(id).toBe("git-workflow-87d7fac1");
    expect(sizes).toEqual([4]);
  });

  it("generate-hashed-ids AC-1 property: newIntentId returns <slug>-<8 hex> and parseIntentId returns the slug", () => {
    fc.assert(
      fc.property(slugArb, (slug) => {
        const id = newIntentId(slug);
        expect(id.startsWith(`${slug}-`)).toBe(true);
        expect(id.slice(slug.length + 1)).toMatch(/^[0-9a-f]{8}$/);
        expect(parseIntentId(id)).toEqual({
          slug,
          hash: id.slice(slug.length + 1),
        });
      }),
      { numRuns: 200, includeErrorInReport: true },
    );
  });

  it.each([
    { label: "001-x", slug: "001-x" },
    { label: "Foo", slug: "Foo" },
    { label: "a--b", slug: "a--b" },
    { label: "an empty slug", slug: "" },
    { label: "-a", slug: "-a" },
    { label: "a-", slug: "a-" },
    { label: "a_b", slug: "a_b" },
    { label: "a space", slug: "a b" },
    { label: "../x", slug: "../x" },
    { label: "a/b", slug: "a/b" },
  ])(
    "generate-hashed-ids AC-3 validateSlug rejects $label with exit 2 naming the slug rule",
    ({ slug }) => {
      const error = thrown(() => validateSlug(slug));
      expect(error.exitCode).toBe(2);
      expect(error.message).toMatch(/slug/i);
    },
  );

  it("generate-hashed-ids AC-3 an intent slug that already ends with an 8-hex hash is rejected with exit 2", () => {
    const error = thrown(() => newIntentId("git-workflow-87d7fac1"));
    expect(error.exitCode).toBe(2);
    expect(error.message).toMatch(/slug/i);
  });

  it("generate-hashed-ids AC-3 property: any string outside ^[a-z0-9]+(-[a-z0-9]+)*$ is rejected", () => {
    const candidate = fc.oneof(
      fc.string({ maxLength: 16 }),
      fc.stringMatching(/^[a-zA-Z0-9 _./-]{0,12}$/),
    );
    fc.assert(
      fc.property(
        candidate.filter((value) => !SLUG_RULE.test(value)),
        (value) => {
          const error = thrown(() => validateSlug(value));
          expect(error.exitCode).toBe(2);
        },
      ),
      { numRuns: 300, includeErrorInReport: true },
    );
  });

  it("generate-hashed-ids AC-4 parseIntentId reports an id without hash as legacy", () => {
    expect(parseIntentId("verification-agents")).toEqual({ legacy: true });
    expect(parseIntentId("git-workflow-87d7fac1")).toEqual({
      slug: "git-workflow",
      hash: "87d7fac1",
    });
  });

  it("generate-hashed-ids AC-2 boltSegment drops the intent hash and keeps legacy bolt ids whole", () => {
    expect(
      boltSegment("git-cli-naming-87d7fac1", "git-workflow-87d7fac1"),
    ).toBe("git-cli-naming");
    expect(boltSegment("verifier-agents-tuning", "verification-agents")).toBe(
      "verifier-agents-tuning",
    );
  });

  it.each(["git-cli", "parse-input", "a", "x2-y3"])(
    "generate-hashed-ids AC-5 validateSlug returns the valid slug %s unchanged",
    (slug) => {
      expect(validateSlug(slug)).toBe(slug);
    },
  );
});

describe("ids in a repository", () => {
  let root = "";

  beforeAll(() => {
    root = makeRepo({
      "memory-bank/intents/git-workflow-87d7fac1/requirements.md":
        requirementsFor("git-workflow-87d7fac1"),
      "memory-bank/intents/verification-agents/requirements.md":
        requirementsFor("verification-agents"),
      "memory-bank/intents/mismatch-0badf00d/requirements.md":
        requirementsFor("mismatch-12345678"),
    });
  });

  afterAll(cleanupTempDirs);

  it("generate-hashed-ids AC-2 newBoltId returns git-cli-naming-87d7fac1 for intent git-workflow-87d7fac1", async () => {
    await expect(
      newBoltId({
        root,
        intent: "git-workflow-87d7fac1",
        unit: "git-cli",
        slug: "naming",
      }),
    ).resolves.toBe("git-cli-naming-87d7fac1");
  });

  it("generate-hashed-ids AC-2 id new --kind bolt prints git-cli-naming-87d7fac1", async () => {
    const result = await runGitCli(root, [
      "id",
      "new",
      "--kind",
      "bolt",
      "--intent",
      "git-workflow-87d7fac1",
      "--unit",
      "git-cli",
      "--slug",
      "naming",
    ]);
    expect(result.code).toBe(0);
    expect(idOut(result.out)).toBe("git-cli-naming-87d7fac1");
  });

  it("generate-hashed-ids AC-2 the intent hash must equal the intent key of requirements.md", async () => {
    const error = await rejected(() =>
      newBoltId({
        root,
        intent: "mismatch-0badf00d",
        unit: "core",
        slug: "naming",
      }),
    );
    expect(error.exitCode).toBe(3);
  });

  it("generate-hashed-ids AC-2 an intent absent from memory-bank/intents is refused with exit 3", async () => {
    const error = await rejected(() =>
      newBoltId({
        root,
        intent: "absent-0123abcd",
        unit: "core",
        slug: "naming",
      }),
    );
    expect(error.exitCode).toBe(3);
  });

  it("generate-hashed-ids AC-2 property: a bolt id ends with the intent hash and boltSegment is <unit>-<slug>", async () => {
    await fc.assert(
      fc.asyncProperty(
        slugArb,
        hashArb,
        slugArb,
        slugArb,
        async (intentSlug, hash, unit, slug) => {
          const intent = `${intentSlug}-${hash}`;
          writeFiles(root, {
            [`memory-bank/intents/${intent}/requirements.md`]:
              requirementsFor(intent),
          });
          const boltId = await newBoltId({ root, intent, unit, slug });
          expect(boltId).toBe(`${unit}-${slug}-${hash}`);
          expect(boltSegment(boltId, intent)).toBe(`${unit}-${slug}`);
        },
      ),
      { numRuns: 30, includeErrorInReport: true },
    );
  });

  it("generate-hashed-ids AC-1 id new --kind intent twice prints two different ids", async () => {
    const first = await runGitCli(root, [
      "id",
      "new",
      "--kind",
      "intent",
      "--slug",
      "git-workflow",
    ]);
    const second = await runGitCli(root, [
      "id",
      "new",
      "--kind",
      "intent",
      "--slug",
      "git-workflow",
    ]);
    expect(first.code).toBe(0);
    expect(second.code).toBe(0);
    expect(idOut(first.out)).toMatch(/^git-workflow-[0-9a-f]{8}$/);
    expect(idOut(second.out)).toMatch(/^git-workflow-[0-9a-f]{8}$/);
    expect(idOut(first.out)).not.toBe(idOut(second.out));
  });

  it.each([
    { label: "intent 001-x", kind: "intent", slug: "001-x" },
    { label: "intent Foo", kind: "intent", slug: "Foo" },
    { label: "intent a--b", kind: "intent", slug: "a--b" },
    { label: "intent empty", kind: "intent", slug: "" },
    { label: "unit Foo", kind: "unit", slug: "Foo" },
    { label: "story a--b", kind: "story", slug: "a--b" },
  ])(
    "generate-hashed-ids AC-3 id new with slug $label exits 2 naming the slug rule",
    async ({ kind, slug }) => {
      const result = await runGitCli(root, [
        "id",
        "new",
        "--kind",
        kind,
        "--slug",
        slug,
      ]);
      expect(result.code).toBe(2);
      expect(result.out).toBe("");
      expect(errorLine(result.err)).toMatch(/slug/i);
    },
  );

  it.each([
    {
      label: "unit Foo",
      unit: "Foo",
      slug: "naming",
      intent: "git-workflow-87d7fac1",
      rule: /slug|unit/i,
    },
    {
      label: "slug 001-x",
      unit: "git-cli",
      slug: "001-x",
      intent: "git-workflow-87d7fac1",
      rule: /slug/i,
    },
    {
      label: "intent ../x",
      unit: "git-cli",
      slug: "naming",
      intent: "../x",
      rule: /intent/i,
    },
  ])(
    "generate-hashed-ids AC-3 id new --kind bolt with invalid $label exits 2 naming the rule",
    async ({ unit, slug, intent, rule }) => {
      const result = await runGitCli(root, [
        "id",
        "new",
        "--kind",
        "bolt",
        "--intent",
        intent,
        "--unit",
        unit,
        "--slug",
        slug,
      ]);
      expect(result.code).toBe(2);
      expect(result.out).toBe("");
      expect(errorLine(result.err)).toMatch(rule);
    },
  );

  it("generate-hashed-ids AC-4 newBoltId for the legacy intent verification-agents is refused with exit 3", async () => {
    const error = await rejected(() =>
      newBoltId({
        root,
        intent: "verification-agents",
        unit: "verifier-agents",
        slug: "naming",
      }),
    );
    expect(error.exitCode).toBe(3);
    expect(error.message).toMatch(/legacy/i);
  });

  it("generate-hashed-ids AC-4 id new --kind bolt for a legacy intent exits 3 and prints no id", async () => {
    const result = await runGitCli(root, [
      "id",
      "new",
      "--kind",
      "bolt",
      "--intent",
      "verification-agents",
      "--unit",
      "verifier-agents",
      "--slug",
      "naming",
    ]);
    expect(result.code).toBe(3);
    expect(result.out).toBe("");
    expect(result.err).toMatch(/legacy/i);
  });

  it.each([
    { kind: "unit", slug: "git-cli" },
    { kind: "story", slug: "parse-input" },
  ])(
    "generate-hashed-ids AC-5 id new --kind $kind returns the validated slug $slug unchanged",
    async ({ kind, slug }) => {
      const result = await runGitCli(root, [
        "id",
        "new",
        "--kind",
        kind,
        "--slug",
        slug,
      ]);
      expect(result.code).toBe(0);
      expect(idOut(result.out)).toBe(slug);
    },
  );
});
