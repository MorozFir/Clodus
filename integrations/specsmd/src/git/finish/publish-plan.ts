/* eslint-disable @typescript-eslint/no-unused-vars */
// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.

// EN: The ordered commands of `publish`: pushes, tag push and the `pr_tool` calls.
// RU: Упорядоченные команды `publish`: push, push тега и вызовы `pr_tool`.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

export interface PublishStep {
  readonly kind: "push-branch" | "push-tag" | "merge-request";
  readonly argv: readonly string[];
  /** EN: Target branch of a `merge-request` step. RU: Целевая ветка шага `merge-request`. */
  readonly target?: string;
}

export interface PublishMergeRequest {
  readonly target: string;
  readonly title: string;
  /** EN: Text after the frontmatter of the file. RU: Текст после frontmatter файла. */
  readonly body: string;
  /** EN: Absolute path of the prepared file. RU: Абсолютный путь подготовленного файла. */
  readonly file: string;
}

export interface PublishPlanInput {
  readonly remote: string;
  readonly prTool: string;
  readonly source: string;
  /** EN: Tag to push, for example `v1.2.0`. RU: Тег для отправки, например `v1.2.0`. */
  readonly tag?: string;
  readonly mergeRequests: readonly PublishMergeRequest[];
}

/**
 * EN: Steps in execution order: push of the branch, push of the tag, one `pr_tool` call per MR/PR.
 * RU: Шаги в порядке выполнения: push ветки, push тега, по одному вызову `pr_tool` на каждый MR/PR.
 */
export function buildPublishPlan(_input: PublishPlanInput): PublishStep[] {
  throw new NotImplementedError();
}

/**
 * EN: The argv array as one POSIX shell line: unsafe elements are single-quoted.
 * RU: Массив argv как одна строка POSIX shell: небезопасные элементы берутся в одинарные кавычки.
 */
export function formatCommand(_argv: readonly string[]): string {
  throw new NotImplementedError();
}
