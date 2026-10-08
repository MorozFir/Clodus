// EN: Tests of changed-line coverage (story green-gate-changed-line-coverage, AC-4, EC-1, EC-2, EC-3).
// RU: Тесты покрытия измененных строк (история green-gate-changed-line-coverage, AC-4, EC-1, EC-2, EC-3).
import { describe, expect, it } from "vitest";
import { computeChangedCoverage } from "./coverage.js";
import { parseGoCoverprofile } from "./parse-go-coverprofile.js";
import { parseLcov } from "./parse-lcov.js";
import { DEFAULT_THRESHOLDS, fixture } from "./test-helpers.js";

const thresholds = DEFAULT_THRESHOLDS;

function changed(entries: Record<string, number[]>): Map<string, number[]> {
  return new Map(Object.entries(entries));
}

describe("computeChangedCoverage lines", () => {
  it("counts only instrumented changed lines (AC-4)", () => {
    const summary = computeChangedCoverage({
      changed: changed({ "src/a.ts": [1, 2, 3, 4] }),
      coverage: parseLcov(
        "SF:src/a.ts\nDA:1,1\nDA:2,0\nDA:3,2\nend_of_record\n",
      ),
      thresholds: { ...thresholds, changed_line_coverage: 0.6 },
    });
    expect(summary.changed_line).toEqual({
      covered: 2,
      total: 3,
      ratio: 0.6667,
      threshold: 0.6,
      status: "pass",
    });
  });

  it("fails below the threshold", () => {
    const summary = computeChangedCoverage({
      changed: changed({ "src/a.ts": [1, 2, 3] }),
      coverage: parseLcov(
        "SF:src/a.ts\nDA:1,1\nDA:2,0\nDA:3,0\nend_of_record\n",
      ),
      thresholds,
    });
    expect(summary.changed_line.status).toBe("fail");
    expect(summary.changed_line.covered).toBe(1);
  });

  it("passes exactly at the threshold", () => {
    const summary = computeChangedCoverage({
      changed: changed({ "src/a.ts": [1, 2, 3, 4, 5] }),
      coverage: parseLcov(
        "SF:src/a.ts\nDA:1,1\nDA:2,1\nDA:3,1\nDA:4,1\nDA:5,0\nend_of_record\n",
      ),
      thresholds,
    });
    expect(summary.changed_line).toMatchObject({ ratio: 0.8, status: "pass" });
  });

  it("reports n/a and passes when no production lines changed (EC-1)", () => {
    const summary = computeChangedCoverage({
      changed: changed({}),
      coverage: parseLcov(""),
      thresholds,
    });
    expect(summary.changed_line).toMatchObject({
      total: 0,
      ratio: null,
      status: "n/a",
    });
    expect(summary.changed_branch).toBeNull();
  });

  it("reports n/a when changed lines are not executable (comments, types)", () => {
    const summary = computeChangedCoverage({
      changed: changed({ "src/a.ts": [10] }),
      coverage: parseLcov("SF:src/a.ts\nDA:1,1\nend_of_record\n"),
      thresholds,
    });
    expect(summary.changed_line.status).toBe("n/a");
    expect(summary.uncovered_files).toEqual([]);
  });

  it("counts every added line of a file missing from the report as uncovered", () => {
    const summary = computeChangedCoverage({
      changed: changed({ "src/a.ts": [1, 2], "src/new.ts": [1, 2, 3] }),
      coverage: parseLcov("SF:src/a.ts\nDA:1,1\nDA:2,1\nend_of_record\n"),
      thresholds,
    });
    expect(summary.uncovered_files).toEqual(["src/new.ts"]);
    expect(summary.changed_line).toMatchObject({
      covered: 2,
      total: 5,
      status: "fail",
    });
  });

  it("lists per-file figures sorted by path", () => {
    const summary = computeChangedCoverage({
      changed: changed({ "src/b.ts": [1], "src/a.ts": [1, 2] }),
      coverage: parseLcov(
        "SF:src/b.ts\nDA:1,1\nend_of_record\nSF:src/a.ts\nDA:1,1\nDA:2,0\nend_of_record\n",
      ),
      thresholds: { ...thresholds, changed_line_coverage: 0 },
    });
    expect(summary.files).toEqual([
      { file: "src/a.ts", covered: 1, total: 2 },
      { file: "src/b.ts", covered: 1, total: 1 },
    ]);
  });
});

describe("coverage path resolution", () => {
  it("matches absolute and subdirectory-relative report paths to repository paths", () => {
    const summary = computeChangedCoverage({
      changed: changed({
        "integrations/specsmd/src/a.ts": [1],
        "integrations/specsmd/src/b.ts": [1],
      }),
      coverage: parseLcov(
        "SF:/work/repo/integrations/specsmd/src/a.ts\nDA:1,1\nend_of_record\nSF:src/b.ts\nDA:1,1\nend_of_record\n",
      ),
      thresholds,
    });
    expect(summary.changed_line).toMatchObject({ covered: 2, total: 2 });
    expect(summary.uncovered_files).toEqual([]);
  });

  it("matches Go import paths by suffix", () => {
    const summary = computeChangedCoverage({
      changed: changed({ "internal/verify/ledger.go": [11, 12, 13, 24] }),
      coverage: parseGoCoverprofile(fixture("go-coverprofile.out")),
      thresholds,
    });
    expect(summary.changed_line).toMatchObject({
      covered: 2,
      total: 2,
      status: "pass",
    });
  });

  it("does not guess when a relative report path matches several changed files", () => {
    const summary = computeChangedCoverage({
      changed: changed({ "a/src/x.ts": [1], "b/src/x.ts": [1] }),
      coverage: parseLcov("SF:src/x.ts\nDA:1,1\nend_of_record\n"),
      thresholds,
    });
    expect(summary.uncovered_files).toEqual(["a/src/x.ts", "b/src/x.ts"]);
    expect(summary.notes.join(" ")).toMatch(/ambiguous/);
  });
});

describe("computeChangedCoverage branches (EC-2)", () => {
  const lcov =
    "SF:src/a.ts\nDA:1,1\nDA:2,1\nBRDA:2,0,0,1\nBRDA:2,0,1,0\nBRDA:2,1,0,1\nBRDA:2,1,1,1\nend_of_record\n";

  it("computes the branch ratio over changed lines", () => {
    const summary = computeChangedCoverage({
      changed: changed({ "src/a.ts": [1, 2] }),
      coverage: parseLcov(lcov),
      thresholds,
    });
    expect(summary.changed_branch).toEqual({
      covered: 3,
      total: 4,
      ratio: 0.75,
      threshold: 0.75,
      status: "pass",
    });
  });

  it("fails below the branch threshold", () => {
    const summary = computeChangedCoverage({
      changed: changed({ "src/a.ts": [1, 2] }),
      coverage: parseLcov(lcov),
      thresholds: { ...thresholds, changed_branch_coverage: 0.9 },
    });
    expect(summary.changed_branch?.status).toBe("fail");
  });

  it("is n/a when no branch lies on a changed line", () => {
    const summary = computeChangedCoverage({
      changed: changed({ "src/a.ts": [1] }),
      coverage: parseLcov(lcov),
      thresholds,
    });
    expect(summary.changed_branch).toMatchObject({
      total: 0,
      ratio: null,
      status: "n/a",
    });
  });

  it("skips the branch threshold and notes it when the format has no branches", () => {
    const summary = computeChangedCoverage({
      changed: changed({ "internal/verify/ledger.go": [11] }),
      coverage: parseGoCoverprofile(fixture("go-coverprofile.out")),
      thresholds,
    });
    expect(summary.changed_branch).toBeNull();
    expect(summary.notes.join(" ")).toMatch(/branch/);
  });
});
