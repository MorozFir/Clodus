/* eslint-disable @typescript-eslint/no-unused-vars */
// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
import type { GitConfig } from "../config/config.js";
import type { Change } from "./changes.js";

// EN: Templates of commit messages and of the MR/PR text; the summary is supplied by the caller.
// RU: Шаблоны сообщений коммитов и текста MR/PR; резюме передает вызывающий.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

/**
 * EN: What an integration merges: a bolt (`id` is the bolt id) or a stage (`id` is `inception` or `operations`).
 * RU: Что интегрируется: болт (`id` - id болта) или стадия (`id` - `inception` или `operations`).
 */
export interface IntegrationTarget {
  readonly kind: "bolt" | "stage";
  readonly id: string;
}

export interface BoltStageInput {
  readonly unit: string;
  readonly bolt: string;
  readonly stage: string;
  readonly summary?: string;
  readonly changes: readonly Change[];
}

export interface BoltCompletionInput {
  readonly unit: string;
  readonly bolt: string;
  readonly summary?: string;
  readonly changes: readonly Change[];
}

export interface IntentStageInput {
  readonly intent: string;
  readonly stage: string;
  readonly summary?: string;
  readonly changes: readonly Change[];
}

export interface IntegrationInput {
  readonly intent: string;
  readonly target: IntegrationTarget;
  readonly topic: string;
  readonly branch: string;
  readonly summary?: string;
  readonly changes: readonly Change[];
}

export interface IntegrationRecordInput {
  readonly intent: string;
  /** EN: Unit of a bolt; required for the target kind `bolt`. RU: Модуль болта; обязателен для вида цели `bolt`. */
  readonly unit?: string;
  readonly target: IntegrationTarget;
  readonly summary?: string;
  readonly changes: readonly Change[];
}

export interface PullRequestInput {
  readonly intent: string;
  readonly target: IntegrationTarget;
  readonly topic: string;
  readonly branch: string;
  readonly summary?: string;
  readonly breaking: readonly string[];
  readonly verification: readonly string[];
  readonly changes: readonly Change[];
}

/**
 * EN: `docs(<unit>): record stage <stage> of bolt <bolt>`, the summary, the change list.
 * RU: `docs(<unit>): record stage <stage> of bolt <bolt>`, резюме, список изменений.
 */
export function renderBoltStageMessage(_input: BoltStageInput): string {
  throw new NotImplementedError();
}

/**
 * EN: `docs(<unit>): complete bolt <bolt>`, the summary, the change list.
 * RU: `docs(<unit>): complete bolt <bolt>`, резюме, список изменений.
 */
export function renderBoltCompletionMessage(
  _input: BoltCompletionInput,
): string {
  throw new NotImplementedError();
}

/**
 * EN: `docs(<intent>): record stage <stage>` of inception and operations, the summary, the change list.
 * RU: `docs(<intent>): record stage <stage>` для inception и operations, резюме, список изменений.
 */
export function renderIntentStageMessage(_input: IntentStageInput): string {
  throw new NotImplementedError();
}

/**
 * EN: `merge(<intent>): integrate bolt <id>` / `integrate stage <id>`, the summary, the change list of the branch.
 * RU: `merge(<intent>): integrate bolt <id>` / `integrate stage <id>`, резюме, список изменений ветки.
 */
export function renderIntegrationMessage(_input: IntegrationInput): string {
  throw new NotImplementedError();
}

/**
 * EN: `docs(<unit>): record integration of bolt <id>` / `docs(<intent>): record integration of stage <id>`.
 * RU: `docs(<unit>): record integration of bolt <id>` / `docs(<intent>): record integration of stage <id>`.
 */
export function renderIntegrationRecordMessage(
  _input: IntegrationRecordInput,
): string {
  throw new NotImplementedError();
}

/**
 * EN: Title and body of an MR/PR: the sections Summary, Changes per module, Breaking changes, Verification.
 * RU: Заголовок и тело MR/PR: разделы Summary, Changes per module, Breaking changes, Verification.
 */
export function renderPullRequest(_input: PullRequestInput): {
  title: string;
  body: string;
} {
  throw new NotImplementedError();
}

/**
 * EN: Returns `text` when it passes `validateCommitMessage`; otherwise throws a refusal (exit 3) that lists every problem.
 * RU: Возвращает `text`, если он проходит `validateCommitMessage`; иначе бросает отказ (код 3) со списком всех проблем.
 */
export function assertValidMessage(_text: string, _config: GitConfig): string {
  throw new NotImplementedError();
}
