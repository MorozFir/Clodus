// EN: Integration of a finished run by `aidlc-run finish`: the bolt record is completed in the bolt worktree, the bolt
// EN: branch is merged with `aidlc-git integrate` from the topic worktree, the run is marked finished and integrated in
// EN: `run-state.json` and the coordinator events are committed on the topic branch. Every external step is a port.
// RU: Интеграция завершенного запуска командой `aidlc-run finish`: запись болта завершается в worktree болта, ветка болта
// RU: сливается через `aidlc-git integrate` из worktree topic, запуск помечается завершенным и интегрированным в
// RU: `run-state.json`, события координатора коммитятся в ветку topic. Каждый внешний шаг - порт.
import type { CommitEventsResult } from "./questions/commit-events.js";
import type { RunEntry } from "./scheduler/types.js";
import { NotImplementedError, type RunExec } from "./types.js";

/**
 * EN: Exit code and output of a step that runs a process.
 * RU: Код завершения и вывод шага, запускающего процесс.
 */
export interface StepOutput {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

/**
 * EN: Input of the completion step: the recorded worktree and branch of the run.
 * RU: Вход шага завершения: записанные worktree и ветка запуска.
 */
export interface CompleteInput {
  readonly root: string;
  readonly intent: string;
  readonly bolt: string;
  readonly worktree: string;
  readonly branch: string | null;
}

/**
 * EN: Input of the integration step: the topic worktree is the working directory of `aidlc-git integrate`.
 * RU: Вход шага интеграции: worktree topic - рабочий каталог `aidlc-git integrate`.
 */
export interface IntegrateInput {
  readonly topicRoot: string;
  readonly intent: string;
  readonly bolt: string;
}

/**
 * EN: External steps of the integration; tests replace any of them.
 * RU: Внешние шаги интеграции; тесты подменяют любой из них.
 */
export interface IntegrationSteps {
  // EN: Topic worktree of the intent: the worktree of `git.topic_branch` in `git worktree list`.
  // RU: Worktree topic намерения: worktree ветки `git.topic_branch` в `git worktree list`.
  readonly topicRoot: (root: string, intent: string) => Promise<string>;
  // EN: `node .specsmd/aidlc/scripts/bolt-complete.cjs <bolt>` in the bolt worktree when `bolt.md` is not complete,
  // EN: then a commit of the changes on the bolt branch.
  // RU: `node .specsmd/aidlc/scripts/bolt-complete.cjs <bolt>` в worktree болта, если `bolt.md` не завершен, затем
  // RU: коммит изменений в ветке болта.
  readonly complete: (input: CompleteInput) => Promise<StepOutput>;
  // EN: `aidlc-git integrate --bolt <bolt> --intent <intent>` with the topic worktree as working directory.
  // RU: `aidlc-git integrate --bolt <bolt> --intent <intent>` с worktree topic в качестве рабочего каталога.
  readonly integrate: (input: IntegrateInput) => Promise<StepOutput>;
  // EN: `commitCoordinatorEvents` of the topic worktree.
  // RU: `commitCoordinatorEvents` worktree topic.
  readonly commitEvents: (
    topicRoot: string,
    intent: string,
  ) => Promise<CommitEventsResult>;
}

/**
 * EN: The real steps; processes go through `exec` (argument arrays, no shell).
 * RU: Настоящие шаги; процессы запускаются через `exec` (массивы аргументов, без shell).
 */
export function defaultIntegrationSteps(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- EN: stub parameter; RU: параметр заглушки
  _exec?: RunExec,
): IntegrationSteps {
  throw new NotImplementedError("defaultIntegrationSteps");
}

/**
 * EN: The finished run to integrate.
 * RU: Завершенный запуск для интеграции.
 */
export interface IntegrateRunInput {
  readonly root: string;
  readonly intent: string;
  readonly bolt: string;
  readonly outcome: "completed" | "failed";
  readonly now?: () => Date;
}

/**
 * EN: Result of the integration: the status written, the run entry after the change, the step outputs and the exit
 * EN: code of the command (the `aidlc-git integrate` code on a conflict, with the `--continue` procedure).
 * RU: Результат интеграции: записанный статус, запись запуска после изменения, выводы шагов и код завершения команды
 * RU: (код `aidlc-git integrate` при конфликте, с процедурой `--continue`).
 */
export interface IntegrateRunResult {
  readonly status: "integrated" | "finished" | "failed";
  readonly run: RunEntry;
  readonly topicRoot: string | null;
  readonly integrate: StepOutput | null;
  readonly events: CommitEventsResult | null;
  readonly exitCode: number;
  readonly procedure: string | null;
}

/**
 * EN: Options of `integrateRun`: replaced steps and the process runner of the real steps.
 * RU: Параметры `integrateRun`: подмененные шаги и запуск процессов для настоящих шагов.
 */
export interface IntegrateRunOptions {
  readonly steps?: Partial<IntegrationSteps>;
  readonly exec?: RunExec;
}

/**
 * EN: Completed outcome: complete, integrate from the topic worktree, `markFinished` and the status `integrated`, commit
 * EN: of the coordinator events; a conflict leaves the run `finished` and commits nothing more; a session bolt skips the
 * EN: integration. Failed outcome: `markFinished(failed)` only.
 * RU: Итог completed: завершение, интеграция из worktree topic, `markFinished` и статус `integrated`, коммит событий
 * RU: координатора; конфликт оставляет запуск `finished` и больше ничего не коммитит; болт сессии пропускает интеграцию.
 * RU: Итог failed: только `markFinished(failed)`.
 */
export function integrateRun(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- EN: stub parameter; RU: параметр заглушки
  _input: IntegrateRunInput,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- EN: stub parameter; RU: параметр заглушки
  _options: IntegrateRunOptions = {},
): Promise<IntegrateRunResult> {
  return Promise.reject(new NotImplementedError("integrateRun"));
}
