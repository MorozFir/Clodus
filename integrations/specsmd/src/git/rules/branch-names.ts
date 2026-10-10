// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
/* eslint-disable @typescript-eslint/no-unused-vars */
import type { GitConfig } from "../config/config.js";

// EN: Branch names: one builder from ids and one classifier shared by the CLI and the guards.
// RU: Имена веток: один построитель по идентификаторам и один классификатор, общие для CLI и защит.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

export type Stage = "inception" | "construction" | "operations";

/**
 * EN: Input of `buildBranchName`; `bolt` is required for the construction stage.
 * RU: Входные данные `buildBranchName`; `bolt` обязателен для стадии construction.
 */
export interface BranchSpec {
  readonly topic: string;
  readonly stage: Stage;
  readonly intent: string;
  readonly bolt?: string;
}

export type BranchKind =
  "topic" | "work" | "release" | "hotfix" | "protected" | "invalid";

/**
 * EN: Classification of a branch name; work names carry their parts (`segment` is the bolt segment).
 * RU: Классификация имени ветки; рабочие имена содержат свои части (`segment` - сегмент болта).
 */
export interface BranchClassification {
  readonly kind: BranchKind;
  readonly topic?: string;
  readonly stage?: Stage;
  readonly segment?: string;
  readonly intent?: string;
  readonly problems?: readonly string[];
}

/**
 * EN: Builds the work branch name; refuses (exit 3) a name longer than `name_max_length`, naming the ids to shorten.
 * RU: Строит имя рабочей ветки; отказывает (код 3) при длине больше `name_max_length`, называя сокращаемые идентификаторы.
 */
export function buildBranchName(_spec: BranchSpec, _config: GitConfig): string {
  throw new NotImplementedError();
}

/**
 * EN: Classifies any branch name as topic, work, release, hotfix, protected or invalid.
 * RU: Классифицирует любое имя ветки: topic, work, release, hotfix, protected или invalid.
 */
export function classifyBranchName(
  _name: string,
  _config: GitConfig,
): BranchClassification {
  throw new NotImplementedError();
}

/**
 * EN: Worktree directory name of the git provider: the branch with `/` replaced by `-`.
 * RU: Имя каталога worktree для провайдера git: ветка с заменой `/` на `-`.
 */
export function worktreeDirName(_branch: string): string {
  throw new NotImplementedError();
}
