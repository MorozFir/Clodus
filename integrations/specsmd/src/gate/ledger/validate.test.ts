import { describe, expect, it } from "vitest";
import { createLedger } from "./ledger.js";
import {
  JsonParseError,
  parseJsonText,
  validateLedger,
  validateReport,
  validateReportShape,
  validateVerdict,
  type ValidationIssue,
  type ValidationResult,
} from "./validate.js";
import {
  loadSchema,
  makeFinding,
  makeVerdict,
  rawFinding,
  rawReport,
  readJsonFile,
  schemaAccepts,
  TESTDATA_DIR,
} from "./test-helpers.js";
import { join } from "node:path";

// EN: Acceptance criteria and edge cases of story findings-schema-validation.
// RU: Критерии приемки и граничные случаи истории findings-schema-validation.

function issuesOf<T>(result: ValidationResult<T>): ValidationIssue[] {
  if (result.ok) {
    throw new Error("expected validation to fail");
  }
  return result.issues;
}

function valueOf<T>(result: ValidationResult<T>): T {
  if (!result.ok) {
    throw new Error(
      `expected validation to pass: ${JSON.stringify(result.issues)}`,
    );
  }
  return result.value;
}

function paths<T>(result: ValidationResult<T>): string[] {
  return issuesOf(result).map((issue) => issue.path);
}

const SOURCE = [
  "export function findByEmail(email: string) {",
  '  return db.query("SELECT * FROM users WHERE email=\'" + email + "\'");',
  "}",
].join("\n");

describe("validateReport: valid reports", () => {
  it("passes a valid security report and normalizes whitespace in the snippet", () => {
    const raw = rawReport("security", [
      rawFinding({
        location: {
          file: "src/repo/user.ts",
          line_start: 1,
          line_end: 3,
          symbol: "findByEmail",
          snippet: '  db.query(\n   "a"   + email )  ',
        },
      }),
    ]);
    const report = valueOf(validateReport(raw));
    expect(report.findings[0]?.location.snippet).toBe(
      'db.query( "a" + email )',
    );
    expect(report.findings[0]?.severity).toBe("high");
    expect(report.findings[0]?.confidence).toBe(0.85);
  });

  it("fills defaults for optional collections and fields", () => {
    const report = valueOf(validateReport(rawReport("security")));
    expect(report.previous).toEqual([]);
    expect(report.unknowns).toEqual([]);
    expect(report.ac_verdicts).toEqual([]);
    expect(report.findings[0]?.needs_decision).toBe(false);
  });

  it("accepts an empty findings list with full coverage", () => {
    const report = valueOf(
      validateReport(
        rawReport("edge-case", [], {
          coverage: [{ file: "src/a.ts", verdict: "reviewed", note: "" }],
        }),
      ),
    );
    expect(report.findings).toEqual([]);
    expect(report.coverage).toHaveLength(1);
  });

  it("accepts the valid fixtures of every role", () => {
    for (const name of [
      "report-security-valid.json",
      "report-functional-valid.json",
      "report-edge-case-valid.json",
    ]) {
      const raw = readJsonFile(join(TESTDATA_DIR, name));
      expect(validateReport(raw).ok, name).toBe(true);
    }
  });

  it("drops unknown extra fields from the normalized object", () => {
    const raw = rawReport("security", [
      rawFinding({
        extra_finding_field: 1,
        location: { ...makeFinding().location, extra_location_field: true },
      }),
    ]);
    raw["extra_top_field"] = "x";
    const report = valueOf(validateReport(raw)) as unknown as Record<
      string,
      unknown
    >;
    expect(report["extra_top_field"]).toBeUndefined();
    const finding = (report["findings"] as Record<string, unknown>[])[0];
    expect(finding?.["extra_finding_field"]).toBeUndefined();
    expect(
      (finding?.["location"] as Record<string, unknown>)[
        "extra_location_field"
      ],
    ).toBeUndefined();
  });
});

describe("validateReport: field rules", () => {
  it("fails a security finding without a CWE rule with a JSON pointer", () => {
    for (const rule of [null, "", "CWE-", "CWE-abc", "cwe-89", "SQLI-89"]) {
      const result = validateReport(
        rawReport("security", [rawFinding({ rule })]),
      );
      expect(paths(result), String(rule)).toContain("/findings/0/rule");
    }
    const missing = rawFinding();
    delete missing["rule"];
    expect(paths(validateReport(rawReport("security", [missing])))).toContain(
      "/findings/0/rule",
    );
  });

  it("fails a security finding without attack with a JSON pointer", () => {
    const noAttack = rawFinding();
    delete noAttack["attack"];
    expect(paths(validateReport(rawReport("security", [noAttack])))).toContain(
      "/findings/0/attack",
    );
    const emptyGain = rawFinding({ attack: { attacker: "x", gain: "" } });
    expect(paths(validateReport(rawReport("security", [emptyGain])))).toContain(
      "/findings/0/attack/gain",
    );
  });

  it("points at the second finding by index", () => {
    const bad = rawFinding({ rule: "nope" });
    const result = validateReport(rawReport("security", [rawFinding(), bad]));
    expect(paths(result)).toContain("/findings/1/rule");
    expect(paths(result)).not.toContain("/findings/0/rule");
  });

  it("does not require CWE or attack for other roles", () => {
    const finding = rawFinding({ rule: null, severity: "low" });
    delete finding["attack"];
    expect(validateReport(rawReport("edge-case", [finding])).ok).toBe(true);
  });

  // EN: `attack` follows `rule` and `spec_ref`: null means "does not apply" and is normalized away.
  // RU: `attack` ведет себя как `rule` и `spec_ref`: null означает «не применимо» и убирается нормализацией.
  it("accepts attack null for other roles and drops it from the normalized finding", () => {
    for (const role of ["functional", "edge-case"] as const) {
      const finding = rawFinding({ rule: null, severity: "low", attack: null });
      const result = validateReport(rawReport(role, [finding]));
      expect(result.ok, role).toBe(true);
      if (result.ok) {
        expect(Object.hasOwn(result.value.findings[0] ?? {}, "attack")).toBe(
          false,
        );
      }
    }
  });

  it("fails a security finding with attack null with a JSON pointer", () => {
    const result = validateReport(
      rawReport("security", [rawFinding({ attack: null })]),
    );
    expect(paths(result)).toContain("/findings/0/attack");
  });

  it("fails severity and confidence out of range", () => {
    expect(
      paths(
        validateReport(
          rawReport("security", [rawFinding({ severity: "urgent" })]),
        ),
      ),
    ).toContain("/findings/0/severity");
    for (const confidence of [-0.1, 1.01, "0.9", Number.NaN]) {
      const result = validateReport(
        rawReport("security", [rawFinding({ confidence })]),
      );
      expect(paths(result), String(confidence)).toContain(
        "/findings/0/confidence",
      );
    }
    for (const confidence of [0, 1, 0.5]) {
      expect(
        validateReport(rawReport("security", [rawFinding({ confidence })])).ok,
      ).toBe(true);
    }
  });

  it("requires at least one evidence item", () => {
    const result = validateReport(
      rawReport("security", [rawFinding({ evidence: [] })]),
    );
    expect(paths(result)).toContain("/findings/0/evidence");
  });

  it("fails a functional report missing an ac_verdicts entry and names the criterion", () => {
    const raw = rawReport("functional", [], {
      ac_verdicts: [
        { ref: "demo-story#AC-1", verdict: "compliant", evidence: [] },
      ],
    });
    const result = validateReport(raw, {
      criteria: ["demo-story#AC-1", "demo-story#AC-2", "demo-story#EC-1"],
    });
    const issues = issuesOf(result);
    expect(issues.map((issue) => issue.criterion)).toEqual([
      "demo-story#AC-2",
      "demo-story#EC-1",
    ]);
    expect(issues[0]?.message).toContain("demo-story#AC-2");
    expect(issues[0]?.path).toBe("/ac_verdicts");
  });

  it("passes a functional report that covers every criterion", () => {
    const raw = rawReport("functional", [], {
      ac_verdicts: [
        {
          ref: "demo-story#AC-1",
          verdict: "compliant",
          evidence: ["src/a.ts:1"],
        },
        { ref: "demo-story#AC-2", verdict: "not_compliant", evidence: [] },
      ],
    });
    expect(
      validateReport(raw, { criteria: ["demo-story#AC-1", "demo-story#AC-2"] })
        .ok,
    ).toBe(true);
  });

  it("requires ac_verdicts to be present in a functional report", () => {
    const raw = rawReport("functional", []);
    delete raw["ac_verdicts"];
    expect(paths(validateReport(raw))).toContain("/ac_verdicts");
    expect(paths(validateReportShape(raw))).toContain("/ac_verdicts");
  });

  it("requires repro for functional and edge-case findings of severity >= medium", () => {
    for (const role of ["functional", "edge-case"] as const) {
      for (const severity of ["critical", "high", "medium"]) {
        const finding = rawFinding({ severity, rule: null });
        const result = validateReport(rawReport(role, [finding]));
        expect(paths(result), `${role}/${severity}`).toContain(
          "/findings/0/repro",
        );
      }
      for (const severity of ["low", "info"]) {
        const finding = rawFinding({ severity, rule: null });
        expect(
          validateReport(rawReport(role, [finding])).ok,
          `${role}/${severity}`,
        ).toBe(true);
      }
      const withRepro = rawFinding({
        severity: "high",
        rule: null,
        repro: { kind: "test", language: "ts", sketch: "expect(f()).toBe(1)" },
      });
      expect(validateReport(rawReport(role, [withRepro])).ok).toBe(true);
    }
  });

  it("treats a repro of kind none as missing", () => {
    const finding = rawFinding({
      severity: "medium",
      rule: null,
      repro: { kind: "none", language: "", sketch: "" },
    });
    expect(paths(validateReport(rawReport("edge-case", [finding])))).toContain(
      "/findings/0/repro",
    );
  });

  it("does not require repro for security findings", () => {
    expect(
      validateReport(
        rawReport("security", [rawFinding({ severity: "medium" })]),
      ).ok,
    ).toBe(true);
  });

  it("fails a malformed role, wrong schema id and a bad round", () => {
    expect(
      paths(validateReport(rawReport("security", [], { role: "Not A Role" }))),
    ).toContain("/role");
    expect(
      paths(
        validateReport(
          rawReport("security", [], { schema: "aidlc-findings/v2" }),
        ),
      ),
    ).toContain("/schema");
    expect(
      paths(validateReport(rawReport("security", [], { round: 0 }))),
    ).toContain("/round");
    expect(
      paths(validateReport(rawReport("security", [], { round: 1.5 }))),
    ).toContain("/round");
  });

  it("fails a mismatching bolt or round against the context", () => {
    const raw = rawReport("security", []);
    expect(paths(validateReport(raw, { bolt: "other-bolt" }))).toContain(
      "/bolt",
    );
    expect(paths(validateReport(raw, { round: 2 }))).toContain("/round");
    expect(validateReport(raw, { bolt: "demo-bolt", round: 1 }).ok).toBe(true);
  });

  it("fails a non-object report", () => {
    for (const raw of [null, 1, "x", []]) {
      expect(paths(validateReport(raw))).toEqual([""]);
    }
  });

  it("reports every issue at once", () => {
    const result = validateReport(
      rawReport("security", [
        rawFinding({ rule: "x", severity: "nope", confidence: 2 }),
      ]),
    );
    expect(paths(result)).toEqual(
      expect.arrayContaining([
        "/findings/0/rule",
        "/findings/0/severity",
        "/findings/0/confidence",
      ]),
    );
  });
});

describe("validateReport: locations in the reviewed tree", () => {
  const readFile = (path: string): string | undefined =>
    path === "src/repo/user.ts" ? SOURCE : undefined;

  function reportAt(location: Record<string, unknown>) {
    return rawReport("security", [
      rawFinding({ location: { ...makeFinding().location, ...location } }),
    ]);
  }

  it("rejects absolute paths, parent traversal and backslashes", () => {
    for (const file of [
      "/etc/passwd",
      "../outside.ts",
      "src/../../x.ts",
      "C:/x.ts",
      "src\\a.ts",
      "",
    ]) {
      const result = validateReport(
        reportAt({ file, line_start: 1, line_end: 1 }),
      );
      expect(paths(result), file).toContain("/findings/0/location/file");
    }
  });

  it("rejects a file that does not exist in the reviewed tree", () => {
    const result = validateReport(
      reportAt({ file: "src/missing.ts", line_start: 1, line_end: 1 }),
      {
        readFile,
      },
    );
    expect(paths(result)).toContain("/findings/0/location/file");
  });

  it("rejects a line range beyond the end of the file", () => {
    const result = validateReport(reportAt({ line_start: 2, line_end: 4 }), {
      readFile,
    });
    expect(paths(result)).toContain("/findings/0/location/line_end");
    const start = validateReport(reportAt({ line_start: 9, line_end: 9 }), {
      readFile,
    });
    expect(paths(start)).toContain("/findings/0/location/line_start");
  });

  it("rejects line_end before line_start and line numbers below 1", () => {
    expect(
      paths(validateReport(reportAt({ line_start: 3, line_end: 2 }))),
    ).toContain("/findings/0/location/line_end");
    expect(
      paths(validateReport(reportAt({ line_start: 0, line_end: 1 }))),
    ).toContain("/findings/0/location/line_start");
  });

  it("keeps a finding whose snippet is absent at the cited lines with evidence_mismatch and confidence 0.5", () => {
    const raw = reportAt({
      line_start: 1,
      line_end: 1,
      snippet: "db.query(sanitize(email))",
      symbol: "findByEmail",
    });
    const finding = valueOf(validateReport(raw, { readFile })).findings[0];
    expect(finding?.evidence_mismatch).toBe(true);
    expect(finding?.confidence).toBe(0.5);
  });

  it("does not raise confidence of a mismatching finding that is already below 0.5", () => {
    const raw = rawReport("security", [
      rawFinding({
        confidence: 0.3,
        location: {
          ...makeFinding().location,
          line_start: 1,
          line_end: 1,
          snippet: "nothing here",
        },
      }),
    ]);
    const finding = valueOf(validateReport(raw, { readFile })).findings[0];
    expect(finding?.evidence_mismatch).toBe(true);
    expect(finding?.confidence).toBe(0.3);
  });

  it("accepts a snippet that matches after whitespace normalization", () => {
    const raw = reportAt({
      line_start: 1,
      line_end: 3,
      snippet:
        'return   db.query("SELECT * FROM users WHERE email=\'"\n + email + "\'");',
    });
    const finding = valueOf(validateReport(raw, { readFile })).findings[0];
    expect(finding?.evidence_mismatch).toBeUndefined();
    expect(finding?.confidence).toBe(0.85);
  });

  it("skips tree checks when no file reader is given", () => {
    expect(
      validateReport(
        reportAt({ file: "src/anything.ts", line_start: 500, line_end: 600 }),
      ).ok,
    ).toBe(true);
  });
});

describe("parseJsonText", () => {
  it("parses valid text", () => {
    expect(parseJsonText('{"a":[1,2]}')).toEqual({ a: [1, 2] });
  });

  it.each([
    ["missing value", '{"a":}', 5],
    ["trailing comma", '{"a":1,}', 7],
    ["empty input", "", 0],
    ["trailing garbage", '{"a":1} x', 8],
    ["unterminated string", '{"a":"b', 7],
    ["unterminated array", "[1,2", 4],
    ["bad literal", '{"a":tru}', 8],
    ["bad number", "[01]", 2],
    ["single quotes", "{'a':1}", 1],
    ["control character in string", '["a\nb"]', 3],
    ["bad escape", '["\\q"]', 3],
  ])("reports the byte offset of a syntax error: %s", (_name, text, offset) => {
    try {
      parseJsonText(text);
      throw new Error("expected a parse error");
    } catch (error) {
      expect(error).toBeInstanceOf(JsonParseError);
      expect((error as JsonParseError).offset).toBe(offset);
      expect((error as JsonParseError).message).toContain(
        `byte ${String(offset)}`,
      );
    }
  });

  it("counts offsets in bytes, not characters", () => {
    try {
      parseJsonText('{"é":}');
      throw new Error("expected a parse error");
    } catch (error) {
      expect((error as JsonParseError).offset).toBe(6);
    }
  });

  it("names the source in the message", () => {
    expect(() => parseJsonText("{", "round-1/security.json")).toThrow(
      /round-1\/security\.json/,
    );
  });
});

describe("validateVerdict", () => {
  it("passes a valid verdict", () => {
    const verdict = valueOf(validateVerdict(makeVerdict()));
    expect(verdict.verdict).toBe("confirm");
  });

  it("fills defaults and drops unknown fields", () => {
    const raw = {
      schema: "aidlc-verdict/v1",
      bolt: "demo-bolt",
      round: 1,
      finding: "f-3b9c0d1e2a4f",
      lens: "reachability",
      verdict: "refute",
      extra: true,
    };
    const verdict = valueOf(validateVerdict(raw)) as unknown as Record<
      string,
      unknown
    >;
    expect(verdict["evidence"]).toEqual([]);
    expect(verdict["severity_adjustment"]).toBe("none");
    expect(verdict["extra"]).toBeUndefined();
  });

  it.each([
    ["lens", "depth"],
    ["verdict", "maybe"],
    ["grounds", "because"],
    ["severity_adjustment", "raise-one"],
    ["finding", "f-123"],
    ["round", 0],
  ])("fails an invalid %s", (field, value) => {
    const result = validateVerdict({ ...makeVerdict(), [field]: value });
    expect(paths(result)).toContain(`/${field}`);
  });

  it("accepts a regression finding id", () => {
    expect(
      validateVerdict(makeVerdict({ finding: "f-3b9c0d1e2a4f-r2" })).ok,
    ).toBe(true);
  });

  it("fails an evidence item without a ref", () => {
    const result = validateVerdict({
      ...makeVerdict(),
      evidence: [{ note: "x" }],
    });
    expect(paths(result)).toContain("/evidence/0/ref");
  });

  it("fails a mismatching bolt or round against the context", () => {
    expect(paths(validateVerdict(makeVerdict(), { bolt: "other" }))).toContain(
      "/bolt",
    );
    expect(paths(validateVerdict(makeVerdict(), { round: 3 }))).toContain(
      "/round",
    );
  });
});

describe("validateLedger", () => {
  it("accepts a new ledger", () => {
    expect(validateLedger(createLedger("demo-bolt")).ok).toBe(true);
  });

  it("accepts the ledger fixture", () => {
    expect(
      validateLedger(readJsonFile(join(TESTDATA_DIR, "ledger-mixed.json"))).ok,
    ).toBe(true);
  });

  it("rejects wrong schema, missing arrays and invalid statuses", () => {
    const ledger = createLedger("demo-bolt") as unknown as Record<
      string,
      unknown
    >;
    expect(paths(validateLedger({ ...ledger, schema: "x" }))).toContain(
      "/schema",
    );
    expect(paths(validateLedger({ ...ledger, findings: undefined }))).toContain(
      "/findings",
    );
    const broken = readJsonFile(join(TESTDATA_DIR, "ledger-mixed.json")) as {
      findings: Record<string, unknown>[];
    };
    const first = broken.findings[0];
    if (first === undefined) {
      throw new Error("fixture has no findings");
    }
    first["status"] = "DONE";
    expect(paths(validateLedger(broken))).toContain("/findings/0/status");
  });
});

// EN: The published JSON Schemas and the TS validators must agree on every structural fixture.
// RU: Опубликованные JSON-схемы и TS-валидаторы должны совпадать на каждом структурном образце.
describe("schema files agree with the validators", () => {
  const securityFinding = rawFinding();
  const functionalFinding = rawFinding({
    rule: null,
    severity: "high",
    repro: { kind: "test", language: "ts", sketch: "x" },
  });
  const without = (
    finding: Record<string, unknown>,
    key: string,
  ): Record<string, unknown> => {
    const copy = { ...finding };
    Reflect.deleteProperty(copy, key);
    return copy;
  };
  const reportWithout = (key: string): Record<string, unknown> => {
    const copy = rawReport("security");
    Reflect.deleteProperty(copy, key);
    return copy;
  };

  const reportCases: [string, unknown][] = [
    ["valid security", rawReport("security", [securityFinding])],
    ["valid functional", rawReport("functional", [functionalFinding])],
    ["valid edge-case", rawReport("edge-case", [functionalFinding])],
    ["empty findings", rawReport("edge-case", [])],
    ["unknown fields", { ...rawReport("security"), extra: 1 }],
    ["not an object", []],
    ["null", null],
    ["wrong schema", rawReport("security", [], { schema: "x" })],
    ["missing bolt", reportWithout("bolt")],
    ["missing coverage", reportWithout("coverage")],
    ["missing findings", reportWithout("findings")],
    ["bad bolt id", rawReport("security", [], { bolt: "Bad Bolt" })],
    ["round zero", rawReport("security", [], { round: 0 })],
    ["round fractional", rawReport("security", [], { round: 1.2 })],
    ["unknown role", rawReport("security", [], { role: "x" })],
    [
      "security without rule",
      rawReport("security", [rawFinding({ rule: null })]),
    ],
    [
      "security with bad rule",
      rawReport("security", [rawFinding({ rule: "CWE-x" })]),
    ],
    [
      "security without attack",
      rawReport("security", [without(securityFinding, "attack")]),
    ],
    [
      "security with attack null",
      rawReport("security", [{ ...securityFinding, attack: null }]),
    ],
    [
      "edge-case with attack null",
      rawReport("edge-case", [{ ...functionalFinding, attack: null }]),
    ],
    [
      "functional without ac_verdicts",
      without(rawReport("functional", [functionalFinding]), "ac_verdicts"),
    ],
    [
      "functional medium without repro",
      rawReport("functional", [rawFinding({ rule: null, severity: "medium" })]),
    ],
    [
      "functional low without repro",
      rawReport("functional", [rawFinding({ rule: null, severity: "low" })]),
    ],
    [
      "edge-case high repro none",
      rawReport("edge-case", [
        rawFinding({ rule: null, repro: { kind: "none" } }),
      ]),
    ],
    ["bad severity", rawReport("security", [rawFinding({ severity: "x" })])],
    [
      "confidence above 1",
      rawReport("security", [rawFinding({ confidence: 1.5 })]),
    ],
    [
      "confidence below 0",
      rawReport("security", [rawFinding({ confidence: -1 })]),
    ],
    [
      "confidence string",
      rawReport("security", [rawFinding({ confidence: "1" })]),
    ],
    ["empty evidence", rawReport("security", [rawFinding({ evidence: [] })])],
    [
      "evidence without ref",
      rawReport("security", [rawFinding({ evidence: [{ note: "x" }] })]),
    ],
    ["bad origin", rawReport("security", [rawFinding({ origin: "later" })])],
    [
      "absolute file",
      rawReport("security", [
        rawFinding({ location: { ...makeFinding().location, file: "/x.ts" } }),
      ]),
    ],
    [
      "parent traversal",
      rawReport("security", [
        rawFinding({
          location: { ...makeFinding().location, file: "a/../../x" },
        }),
      ]),
    ],
    [
      "zero line",
      rawReport("security", [
        rawFinding({ location: { ...makeFinding().location, line_start: 0 } }),
      ]),
    ],
    [
      "empty snippet",
      rawReport("security", [
        rawFinding({ location: { ...makeFinding().location, snippet: "" } }),
      ]),
    ],
    [
      "bad coverage verdict",
      rawReport("security", [], { coverage: [{ file: "a", verdict: "x" }] }),
    ],
    [
      "bad previous state",
      rawReport("security", [], {
        previous: [{ id: "f-1", state: "x", evidence: "" }],
      }),
    ],
  ];

  it.each(reportCases)("findings schema: %s", (_name, raw) => {
    const schema = loadSchema("findings");
    expect(validateReportShape(raw).ok).toBe(schemaAccepts(schema, raw));
  });

  const verdictCases: [string, unknown][] = [
    ["valid", makeVerdict()],
    ["unknown fields", { ...makeVerdict(), extra: 1 }],
    ["bad lens", { ...makeVerdict(), lens: "x" }],
    ["bad verdict", { ...makeVerdict(), verdict: "x" }],
    ["bad grounds", { ...makeVerdict(), grounds: "x" }],
    ["bad adjustment", { ...makeVerdict(), severity_adjustment: "x" }],
    ["bad finding id", { ...makeVerdict(), finding: "x" }],
    ["regression id", { ...makeVerdict(), finding: "f-3b9c0d1e2a4f-r3" }],
    ["round zero", { ...makeVerdict(), round: 0 }],
    ["not an object", 3],
  ];

  it.each(verdictCases)("verdict schema: %s", (_name, raw) => {
    const schema = loadSchema("verdict");
    expect(validateVerdict(raw).ok).toBe(schemaAccepts(schema, raw));
  });

  const ledgerFixture = readJsonFile(
    join(TESTDATA_DIR, "ledger-mixed.json"),
  ) as Record<string, unknown>;
  const ledgerCases: [string, unknown][] = [
    ["new ledger", createLedger("demo-bolt")],
    ["mixed fixture", ledgerFixture],
    ["wrong schema", { ...ledgerFixture, schema: "x" }],
    ["missing findings", { ...ledgerFixture, findings: undefined }],
    [
      "bad suppressed reason",
      {
        ...ledgerFixture,
        suppressed: [{ fingerprint: "a", round: 1, reason: "because" }],
      },
    ],
  ];

  it.each(ledgerCases)("ledger schema: %s", (_name, raw) => {
    const schema = loadSchema("ledger");
    const cleaned = JSON.parse(JSON.stringify(raw)) as unknown;
    expect(validateLedger(cleaned).ok).toBe(schemaAccepts(schema, cleaned));
  });

  it("the schema files carry their schema identifiers", () => {
    expect(JSON.stringify(loadSchema("findings"))).toContain(
      "aidlc-findings/v1",
    );
    expect(JSON.stringify(loadSchema("verdict"))).toContain("aidlc-verdict/v1");
    expect(JSON.stringify(loadSchema("ledger"))).toContain(
      "aidlc-findings-ledger/v1",
    );
  });
});
