import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import ts from "typescript";
import { PACKAGE_ROOT, cleanupTempDirs, makeTempDir } from "./test-helpers.js";

afterEach(cleanupTempDirs);

function loadOptions(): ts.CompilerOptions {
  const configPath = join(PACKAGE_ROOT, "tsconfig.json");
  const read = ts.readConfigFile(configPath, (path) => ts.sys.readFile(path));
  const parsed = ts.parseJsonConfigFileContent(
    read.config,
    ts.sys,
    PACKAGE_ROOT,
  );
  return { ...parsed.options, noEmit: true, types: [] };
}

// EN: Compiles one source text with the options of the package tsconfig.json and returns error codes.
// RU: Компилирует исходный текст с опциями tsconfig.json пакета и возвращает коды ошибок.
function diagnosticCodes(source: string): number[] {
  const dir = makeTempDir("aidlc-ts-");
  const file = join(dir, "sample.ts");
  writeFileSync(join(dir, "package.json"), '{"type":"module"}');
  writeFileSync(file, source);
  const program = ts.createProgram([file], loadOptions());
  return ts.getPreEmitDiagnostics(program).map((diagnostic) => diagnostic.code);
}

describe("tsconfig.json strictness", () => {
  it("accepts well-typed code", () => {
    expect(
      diagnosticCodes(
        "export function f(items: string[]): string { return items[0] ?? ''; }\n",
      ),
    ).toEqual([]);
  });

  it("rejects an implicit any", () => {
    expect(diagnosticCodes("export function f(x) { return x; }\n")).toContain(
      7006,
    );
  });

  it("rejects an unchecked index access", () => {
    const codes = diagnosticCodes(
      "export function f(items: string[]): string { return items[0]; }\n",
    );
    expect(codes).toContain(2322);
  });

  it("rejects undefined assigned to an optional property", () => {
    const codes = diagnosticCodes(
      "interface O { a?: string }\nexport const o: O = { a: undefined };\n",
    );
    expect(codes).toContain(2375);
  });

  it("declares the compiler options required by the design", () => {
    const options = loadOptions();
    expect(options.strict).toBe(true);
    expect(options.noUncheckedIndexedAccess).toBe(true);
    expect(options.exactOptionalPropertyTypes).toBe(true);
    expect(options.verbatimModuleSyntax).toBe(true);
    expect(options.module).toBe(ts.ModuleKind.NodeNext);
    expect(options.moduleResolution).toBe(ts.ModuleResolutionKind.NodeNext);
    expect(options.target).toBe(ts.ScriptTarget.ES2022);
  });
});
