// EN: Command `aidlc-models complexity`: writes the `models.complexity` block of `bolt.md`.
// RU: Команда `aidlc-models complexity`: записывает блок `models.complexity` в `bolt.md`.
import { lstatSync } from "node:fs";
import { join } from "node:path";
import type { CommandSpec } from "../../shared/cli.js";
import { writeFrontmatter } from "../../shared/frontmatter.js";
import { isRecord } from "../config/check.js";
import { ModelConfigError } from "../config/errors.js";
import {
  COMPLEXITIES,
  isComplexity,
  type Complexity,
} from "../config/scales.js";
import { RISK_FLAGS, assessComplexity } from "../complexity/rubric.js";
import { ASSIGNMENT_FILE } from "../resolve/freeze.js";
import {
  boltPaths,
  findRoot,
  readBoltDocument,
  withBoltFile,
} from "./context.js";
import { ModelsInputError } from "./errors.js";

// EN: Whether the bolt already has a frozen assignment (a link counts as present).
// RU: Есть ли у болта замороженное назначение (ссылка считается присутствием).
function isFrozen(boltDir: string): boolean {
  try {
    lstatSync(join(boltDir, ASSIGNMENT_FILE));
    return true;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      return false;
    }
    throw error;
  }
}

// EN: Comma-separated flags; an empty text is an empty list.
// RU: Флаги через запятую; пустой текст - пустой список.
function parseRisk(text: string): string[] {
  return text
    .split(",")
    .map((flag) => flag.trim())
    .filter((flag) => flag !== "");
}

export const complexityCommand: CommandSpec = {
  name: "complexity",
  summary:
    "Assess the complexity of a bolt by the rubric and store it in models.complexity of bolt.md",
  options: {
    bolt: {
      type: "string",
      required: true,
      valueName: "id",
      description: "Bolt id",
    },
    risk: {
      type: "string",
      valueName: "flags",
      description:
        "Risk flags, comma-separated (security, data-migration, public-interface); replaces the stored flags",
    },
    set: {
      type: "string",
      valueName: "level",
      description: `Override the level (${COMPLEXITIES.join(", ")}); requires --reason`,
    },
    reason: {
      type: "string",
      valueName: "text",
      description: "Reason of the override",
    },
  },
  run: async (context) => {
    const id = context.requireString("bolt");
    const set = context.getString("set");
    const reason = context.getString("reason");
    if (set === undefined && reason !== undefined) {
      throw new ModelsInputError("--reason requires --set");
    }
    let override: Complexity | undefined;
    if (set !== undefined) {
      if (!isComplexity(set)) {
        throw new ModelsInputError(
          `invalid level ${JSON.stringify(set)} for --set; expected one of ${COMPLEXITIES.join(", ")}`,
        );
      }
      if (reason === undefined || reason.trim() === "") {
        throw new ModelsInputError("--set requires a non-empty --reason");
      }
      override = set;
    }
    const { dir, file } = boltPaths(findRoot(context.cwd), id);
    if (isFrozen(dir)) {
      throw new ModelsInputError(
        `bolt ${id} has a frozen assignment; the level of a started bolt is not changed`,
      );
    }
    const document = await readBoltDocument(file);
    const data = document.data;
    const models: unknown = data["models"];
    if (models !== undefined && models !== null && !isRecord(models)) {
      throw new ModelConfigError(file, [
        { path: "models", message: "must be a mapping" },
      ]);
    }
    const stored: unknown = isRecord(models) ? models["complexity"] : undefined;
    const risk = context.getString("risk");
    const flags = risk === undefined ? undefined : parseRisk(risk);
    for (const flag of flags ?? []) {
      if (!RISK_FLAGS.some((known) => known === flag)) {
        throw new ModelsInputError(
          `invalid risk flag ${JSON.stringify(flag)} for --risk; expected one of ${RISK_FLAGS.join(", ")}`,
        );
      }
    }
    const assessment = withBoltFile(file, () =>
      assessComplexity(
        data["complexity"],
        risk === undefined
          ? isRecord(stored)
            ? stored["risk"]
            : undefined
          : flags,
      ),
    );
    const block = {
      level: override ?? assessment.level,
      source: override === undefined ? assessment.source : "override",
      score: assessment.score,
      risk: assessment.risk,
      rationale: assessment.rationale,
      override_reason: override === undefined ? null : (reason ?? null),
    };
    const rest = isRecord(models)
      ? Object.fromEntries(
          Object.entries(models).filter(([key]) => key !== "complexity"),
        )
      : { pin: null };
    document.set("models", { complexity: block, ...rest });
    await writeFrontmatter(file, document);
    return {
      text: `bolt ${id}: complexity ${block.level} (${block.source}); ${block.rationale}`,
      result: { bolt: id, complexity: block },
    };
  },
};
