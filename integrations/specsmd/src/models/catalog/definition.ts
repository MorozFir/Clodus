// EN: Fallback resolution of the `verify.*` roles from their definition frontmatter.
// RU: Запасное разрешение ролей `verify.*` по frontmatter их определений.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseDocument } from "yaml";
import { MODEL_ID_PATTERN } from "../config/check.js";
import { ModelConfigError } from "../config/errors.js";
import type { Complexity } from "../config/scales.js";
import { stageDefault } from "./catalogue.js";
import type { Catalogue, DefinitionResolution } from "./types.js";

// EN: File name prefix of the role definitions.
// RU: Префикс имен файлов определений ролей.
export const ROLE_PREFIX = "aidlc-";

const VERIFY_STAGE = /^verify\.([a-z][a-z0-9]*(?:-[a-z0-9]+)*)$/;
const FRONTMATTER = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/;
// EN: Value of `model:` that selects the client default instead of a concrete model.
// RU: Значение `model:`, выбирающее модель клиента по умолчанию, а не конкретную модель.
const INHERIT = "inherit";

// EN: `aidlc-test-author` -> `verify.test-author`.
// RU: `aidlc-test-author` -> `verify.test-author`.
export function roleStageKey(roleName: string): string {
  return `verify.${roleName.slice(ROLE_PREFIX.length)}`;
}

/**
 * EN: The `model:` value of the frontmatter of `<agentsDir>/aidlc-<role>.md` for a `verify.<role>` stage; `null` for a
 * EN: missing file, a missing or malformed value, or a key that is not a plain role segment.
 * RU: Значение `model:` из frontmatter `<agentsDir>/aidlc-<role>.md` для стадии `verify.<role>`; `null` для
 * RU: отсутствующего файла, отсутствующего или некорректного значения и ключа, не являющегося простым сегментом роли.
 */
export function readDefinitionModel(
  agentsDir: string,
  stage: string,
): string | null {
  const role = VERIFY_STAGE.exec(stage)?.[1];
  if (role === undefined) {
    return null;
  }
  const file = join(agentsDir, `${ROLE_PREFIX}${role}.md`);
  if (!existsSync(file)) {
    return null;
  }
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    throw new ModelConfigError(
      file,
      [{ path: "", message: "cannot read the role definition" }],
      { cause: error },
    );
  }
  const frontmatter = FRONTMATTER.exec(text)?.[1] ?? "";
  const document = parseDocument(frontmatter, { schema: "core" });
  const model: unknown =
    document.errors.length === 0 ? document.get("model") : null;
  return typeof model === "string" &&
    model !== INHERIT &&
    !model.startsWith("-") &&
    MODEL_ID_PATTERN.test(model)
    ? model
    : null;
}

/**
 * EN: Resolves a `verify.*` stage to the model of its definition; tier and effort come from the catalogue.
 * EN: `null` for any other stage or when the definition has no model.
 * RU: Разрешает стадию `verify.*` в модель ее определения; уровень и усилие берутся из каталога.
 * RU: `null` для любой другой стадии или если в определении нет модели.
 */
export function resolveFromDefinition(
  catalogue: Catalogue,
  stage: string,
  complexity: Complexity,
  options: { readonly agentsDir: string },
): DefinitionResolution | null {
  const model = readDefinitionModel(options.agentsDir, stage);
  const fallback = stageDefault(catalogue, stage, complexity);
  if (model === null || fallback === null) {
    return null;
  }
  return {
    stage,
    tier: fallback.tier,
    effort: fallback.effort,
    model,
    source: "definition",
  };
}
