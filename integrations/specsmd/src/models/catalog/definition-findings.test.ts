import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadBuiltinCatalogue } from "./catalogue.js";
import { readDefinitionModel, resolveFromDefinition } from "./definition.js";
import { ModelConfigError } from "../config/errors.js";
import { ROOT, thrown } from "./test-helpers.js";

// EN: Writes `aidlc-implementer.md` with the given text into a fresh directory and returns the directory.
// RU: Записывает `aidlc-implementer.md` с заданным текстом в новый каталог и возвращает каталог.
function dirWith(text: string): string {
  const dir = mkdtempSync(join(tmpdir(), "definition-findings-"));
  writeFileSync(join(dir, "aidlc-implementer.md"), text, "utf8");
  return dir;
}

function frontmatter(line: string): string {
  return `---\nname: aidlc-implementer\n${line}\n---\nBody\n`;
}

const STAGE = "verify.implementer";

describe("definition findings", () => {
  it("f-617bb7caaaf1 trailing yaml comment is not part of the model", () => {
    const dir = dirWith(frontmatter("model: opus # note"));
    expect(readDefinitionModel(dir, STAGE)).toBe("opus");
    const resolved = resolveFromDefinition(
      loadBuiltinCatalogue(ROOT),
      STAGE,
      "medium",
      { agentsDir: dir },
    );
    expect(resolved?.model).toBe("opus");
  });

  it("f-617bb7caaaf1 double quoted model value is read", () => {
    const dir = dirWith(frontmatter('model: "opus"'));
    expect(readDefinitionModel(dir, STAGE)).toBe("opus");
    const resolved = resolveFromDefinition(
      loadBuiltinCatalogue(ROOT),
      STAGE,
      "medium",
      { agentsDir: dir },
    );
    expect(resolved?.model).toBe("opus");
  });

  it("f-617bb7caaaf1 single quoted model value is read", () => {
    const dir = dirWith(frontmatter("model: 'sonnet'"));
    expect(readDefinitionModel(dir, STAGE)).toBe("sonnet");
    const resolved = resolveFromDefinition(
      loadBuiltinCatalogue(ROOT),
      STAGE,
      "medium",
      { agentsDir: dir },
    );
    expect(resolved?.model).toBe("sonnet");
  });

  it("f-f64783aa2d90 byte order mark before the frontmatter is ignored", () => {
    const dir = dirWith(
      String.fromCodePoint(0xfeff) + frontmatter("model: opus"),
    );
    expect(readDefinitionModel(dir, STAGE)).toBe("opus");
  });

  it("f-a03fd44bed5a inherit means no definition model", () => {
    const dir = dirWith(frontmatter("model: inherit"));
    expect(readDefinitionModel(dir, STAGE)).toBeNull();
    expect(
      resolveFromDefinition(loadBuiltinCatalogue(ROOT), STAGE, "medium", {
        agentsDir: dir,
      }),
    ).toBeNull();
  });

  it("f-ae4fcbd7bdec model value starting with a dash is not a model", () => {
    const dir = dirWith(frontmatter("model: -x"));
    expect(readDefinitionModel(dir, STAGE)).toBeNull();
  });

  it("f-f40e0f8219e6 unreadable definition path is a config error", () => {
    const dir = mkdtempSync(join(tmpdir(), "definition-findings-"));
    const path = join(dir, "aidlc-implementer.md");
    mkdirSync(path);
    const error = thrown(() => readDefinitionModel(dir, STAGE));
    expect(error).toBeInstanceOf(ModelConfigError);
    const configError = error as ModelConfigError;
    expect(configError.file).toBe(path);
    expect(configError.exitCode).toBe(5);
  });
});
