import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ASSIGNMENT_FILE, freezeBolt, readFrozenAssignment } from "./freeze.js";
import type { FreezeOptions } from "./freeze.js";
import { serializeAssignment } from "./resolve.js";
import { configError, contextWith, freezeCatalogue } from "./test-helpers.js";
import type { Assignment, FrozenAssignment } from "./types.js";

const STAGE = "construction.spike.explore";

const VALID_ENTRY: Assignment = {
  stage: STAGE,
  client: "client-a",
  tier: "standard",
  model: "model-b",
  effort: "medium",
  client_effort: "m",
  complexity: { level: "medium", source: "defaulted" },
  provenance: { tier: "catalogue", effort: "tier_effort", model: "profile" },
  notes: [],
  source: "resolved",
};

const tempBoltDir = (): string =>
  join(mkdtempSync(join(tmpdir(), "freeze-findings-")), "bolt-x");

// EN: Writes a frozen file with the given entry under the key STAGE and reads it back.
// RU: Пишет замороженный файл с заданной записью под ключом STAGE и читает его обратно.
function readWith(
  entry: unknown,
  patch: Record<string, unknown> = {},
  key: string = STAGE,
): FrozenAssignment | null {
  const dir = tempBoltDir();
  mkdirSync(join(dir, "models"), { recursive: true });
  writeFileSync(
    join(dir, ASSIGNMENT_FILE),
    JSON.stringify({
      schema: "aidlc-model-assignment/v1",
      bolt: "bolt-x",
      created: "2026-02-03T04:05:06.000Z",
      stages: { [key]: entry },
      ...patch,
    }),
  );
  return readFrozenAssignment(dir);
}

const without = (field: keyof Assignment): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(VALID_ENTRY).filter(([key]) => key !== field),
  );

function options(boltDir: string, now: Date): FreezeOptions {
  return {
    ...contextWith({ catalogue: freezeCatalogue() }),
    boltDir,
    boltId: "bolt-x",
    boltType: "spike-bolt",
    now: () => now,
  };
}

// EN: Returns what `fn` throws; an assertion failure when nothing is thrown.
// RU: Возвращает то, что выбросила `fn`; падение проверки, если ничего не выброшено.
function thrown(fn: () => unknown): unknown {
  try {
    fn();
  } catch (error) {
    return error;
  }
  return expect.fail("expected the call to throw");
}

// EN: Repro tests of the round 1 findings of the frozen assignment.
// RU: Тесты-воспроизведения замечаний раунда 1 для замороженного назначения.
describe("freeze findings", () => {
  it("f-2c124b0b5f7d frozen entry missing assignment fields is invalid", () => {
    expect(readWith(VALID_ENTRY)?.stages[STAGE]).toEqual(VALID_ENTRY);
    for (const field of [
      "stage",
      "client",
      "provenance",
      "notes",
      "complexity",
      "source",
    ] as const) {
      configError(thrown(() => readWith(without(field))));
    }
  });

  it("f-2c124b0b5f7d frozen entry whose stage differs from its key is invalid", () => {
    configError(
      thrown(() =>
        readWith({ ...VALID_ENTRY, stage: "construction.spike.document" }),
      ),
    );
  });

  it("f-2c124b0b5f7d frozen file with a non-string bolt is invalid", () => {
    configError(thrown(() => readWith(VALID_ENTRY, { bolt: 7 })));
  });

  it("f-799f2b6d98ef frozen entry with a non-string client_effort is invalid", () => {
    configError(
      thrown(() => readWith({ ...VALID_ENTRY, client_effort: ["--x"] })),
    );
    expect(
      readWith({ ...VALID_ENTRY, client_effort: null })?.stages[STAGE]
        ?.client_effort,
    ).toBeNull();
  });

  it("f-799f2b6d98ef frozen entry with an empty or non-string client is invalid", () => {
    for (const client of ["", 3, null]) {
      configError(thrown(() => readWith({ ...VALID_ENTRY, client })));
    }
  });

  it("f-799f2b6d98ef frozen stage key that is not a stage key is invalid", () => {
    configError(
      thrown(() =>
        readWith({ ...VALID_ENTRY, stage: "../other" }, {}, "../other"),
      ),
    );
  });

  it("f-799f2b6d98ef frozen entry with values outside the enums is invalid", () => {
    const variants: unknown[] = [
      { ...VALID_ENTRY, provenance: { ...VALID_ENTRY.provenance, tier: "x" } },
      {
        ...VALID_ENTRY,
        provenance: { ...VALID_ENTRY.provenance, effort: "x" },
      },
      {
        ...VALID_ENTRY,
        provenance: { ...VALID_ENTRY.provenance, model: "x" },
      },
      { ...VALID_ENTRY, complexity: { level: "huge", source: "rubric" } },
      { ...VALID_ENTRY, complexity: { level: "low", source: "guess" } },
      { ...VALID_ENTRY, notes: [1] },
      { ...VALID_ENTRY, source: "frozen" },
    ];
    for (const entry of variants) {
      configError(thrown(() => readWith(entry)));
    }
  });

  it("f-4bdc0166eefc frozen entry with a model id starting with a dash is invalid", () => {
    for (const model of ["-x", "--dangerous"]) {
      configError(thrown(() => readWith({ ...VALID_ENTRY, model })));
    }
  });

  it("f-ef1c693e86c6 concurrent freezes without force leave one file and one exit 5", async () => {
    const boltDir = tempBoltDir();
    const first = freezeBolt(
      options(boltDir, new Date("2026-01-01T00:00:00.000Z")),
    );
    const second = freezeBolt(
      options(boltDir, new Date("2027-01-01T00:00:00.000Z")),
    );
    const results = await Promise.allSettled([first, second]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(rejected).toHaveLength(1);
    expect(fulfilled).toHaveLength(1);
    const failure = configError((rejected[0] as PromiseRejectedResult).reason);
    expect(failure.exitCode).toBe(5);
    const winner = (fulfilled[0] as PromiseFulfilledResult<FrozenAssignment>)
      .value;
    expect(readFileSync(join(boltDir, ASSIGNMENT_FILE), "utf8")).toBe(
      serializeAssignment(winner),
    );
  });
});
