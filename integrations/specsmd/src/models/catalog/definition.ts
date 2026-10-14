// EN: Fallback resolution of the `verify.*` roles from their definition frontmatter.
// RU: Запасное разрешение ролей `verify.*` по frontmatter их определений.
import type { Complexity } from "../config/scales.js";
import {
  notImplemented,
  type Catalogue,
  type DefinitionResolution,
} from "./types.js";

// EN: File name prefix of the role definitions.
// RU: Префикс имен файлов определений ролей.
export const ROLE_PREFIX = "aidlc-";

// EN: `aidlc-test-author` -> `verify.test-author`.
// RU: `aidlc-test-author` -> `verify.test-author`.
export function roleStageKey(roleName: string): string {
  return notImplemented("roleStageKey", roleName);
}

export function readDefinitionModel(
  agentsDir: string,
  stage: string,
): string | null {
  return notImplemented("readDefinitionModel", agentsDir, stage);
}

export function resolveFromDefinition(
  catalogue: Catalogue,
  stage: string,
  complexity: Complexity,
  options: { readonly agentsDir: string },
): DefinitionResolution | null {
  return notImplemented(
    "resolveFromDefinition",
    catalogue,
    stage,
    complexity,
    options,
  );
}
