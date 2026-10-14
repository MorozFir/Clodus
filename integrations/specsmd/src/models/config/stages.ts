// EN: Validation of per-stage rules shared by the project and personal layers.
// RU: Проверка правил по стадиям, общая для слоев проекта и пользователя.
import {
  at,
  checkEnum,
  checkModelId,
  checkTier,
  isRecord,
  rejectUnknown,
  type Issues,
} from "./check.js";
import { COMPLEXITIES, EFFORTS } from "./scales.js";

/**
 * EN: Checks the `stages` mapping: known stage keys, tier or by_complexity, effort, model id and interactive flag.
 * RU: Проверяет отображение `stages`: известные ключи стадий, tier или by_complexity, effort, идентификатор модели и флаг interactive.
 */
export function validateStages(
  value: unknown,
  path: string,
  knownStages: ReadonlySet<string>,
  issues: Issues,
): void {
  if (!isRecord(value)) {
    issues.push({ path, message: "must be a mapping of stage keys" });
    return;
  }
  for (const [stage, rule] of Object.entries(value)) {
    const stagePath = at(path, stage);
    if (!knownStages.has(stage)) {
      issues.push({
        path: stagePath,
        message: `unknown stage key "${stage}"; the catalogue defines the known keys`,
      });
    }
    if (!isRecord(rule)) {
      issues.push({ path: stagePath, message: "must be a mapping" });
      continue;
    }
    rejectUnknown(
      rule,
      ["tier", "by_complexity", "effort", "model", "interactive"],
      stagePath,
      issues,
    );
    if ("tier" in rule) {
      checkTier(rule["tier"], at(stagePath, "tier"), issues);
    }
    if ("tier" in rule && "by_complexity" in rule) {
      issues.push({
        path: stagePath,
        message: "tier and by_complexity are mutually exclusive",
      });
    }
    if ("by_complexity" in rule) {
      const byPath = at(stagePath, "by_complexity");
      const by = rule["by_complexity"];
      if (!isRecord(by)) {
        issues.push({ path: byPath, message: "must be a mapping" });
      } else {
        rejectUnknown(by, COMPLEXITIES, byPath, issues);
        for (const complexity of COMPLEXITIES) {
          checkTier(by[complexity], at(byPath, complexity), issues);
        }
      }
    }
    if ("effort" in rule) {
      checkEnum(rule["effort"], EFFORTS, at(stagePath, "effort"), issues);
    }
    if ("model" in rule) {
      checkModelId(rule["model"], at(stagePath, "model"), issues);
    }
    if ("interactive" in rule && typeof rule["interactive"] !== "boolean") {
      issues.push({
        path: at(stagePath, "interactive"),
        message: "must be a boolean",
      });
    }
  }
}
