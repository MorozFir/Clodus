// EN: Key classes of the settings files, as in `integrations/specsmd/src/shared/settings-overlay.ts`. The installer
// EN: package cannot import that module (its `rootDir` is `src`), so the table is repeated here.
// RU: Классы ключей файлов настроек, как в `integrations/specsmd/src/shared/settings-overlay.ts`. Пакет установщика не
// RU: может импортировать тот модуль (его `rootDir` равен `src`), поэтому таблица повторена здесь.

/**
 * EN: Class of a top-level key: `project` only in the committed file, `both` in either file, `personal` only in the
 * EN: personal file.
 * RU: Класс ключа верхнего уровня: `project` только в файле проекта, `both` в любом, `personal` только в личном.
 */
export type KeyClass = "project" | "personal" | "both";

function classified(
  groups: Partial<Record<KeyClass, readonly string[]>>,
): Readonly<Record<string, KeyClass>> {
  const table: Record<string, KeyClass> = {};
  for (const [keyClass, keys] of Object.entries(groups)) {
    for (const key of keys) {
      table[key] = keyClass as KeyClass;
    }
  }
  return table;
}

/**
 * EN: Settings files checked by the doctor: name without extension -> key table.
 * RU: Файлы настроек, проверяемые doctor: имя без расширения -> таблица ключей.
 */
export const SETTINGS_FILES: Readonly<
  Record<string, Readonly<Record<string, KeyClass>>>
> = {
  git: classified({
    project: [
      "target_branch",
      "base_branch",
      "protected_branches",
      "remote",
      "bolt_branches",
      "bolt_integration",
      "merge_strategy",
      "pr_tool",
      "name_max_length",
      "commit",
      "merge_request",
      "suite",
    ],
    both: ["schema", "worktree_provider", "worktree_root"],
  }),
  execution: classified({
    project: [
      "orca_required",
      "accept_coordinator_prompts",
      "audit_log",
      "subagent_resume",
    ],
    both: [
      "schema",
      "backend",
      "cost",
      "max_parallel_bolts",
      "verifiers_per_bolt",
      "max_parallel_refuters",
      "min_free_memory_mb",
      "tests",
    ],
  }),
  autonomy: classified({
    project: ["default_level", "history"],
    both: ["schema", "notify"],
  }),
  "model-selection": classified({
    project: [
      "constraints",
      "prices",
      "on_unavailable",
      "default_client",
      "discovery",
      "effort_by_complexity",
      "free_routing",
    ],
    personal: ["client", "executor", "available_models", "unavailable_models"],
    both: ["schema", "clients", "stages", "tiers"],
  }),
};
