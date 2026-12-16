import { basename, isAbsolute } from "node:path";
import { RefusalError } from "../errors.js";

// EN: The ordered commands of `publish`: pushes, tag push and the `pr_tool` calls.
// RU: Упорядоченные команды `publish`: push, push тега и вызовы `pr_tool`.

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
 * EN: True when the configured `pr_tool` is `glab` (by its file name); every other tool takes the `gh` call shapes.
 * RU: Истина, если настроенный `pr_tool` - `glab` (по имени файла); любой другой инструмент принимает формы вызовов `gh`.
 */
export function isGlabTool(prTool: string): boolean {
  return basename(prTool) === "glab";
}

/**
 * EN: `pr_tool` is a bare command name or an absolute path; a relative path with a separator would run a program of
 * EN: the work tree and is refused (exit 3).
 * RU: `pr_tool` - простое имя команды или абсолютный путь; относительный путь с разделителем запустил бы программу
 * RU: рабочего дерева и отклоняется (код 3).
 */
export function assertPrTool(tool: string): void {
  if (tool.includes("/") && !isAbsolute(tool)) {
    throw new RefusalError(
      `pr_tool "${tool}" must be a bare command name or an absolute path`,
    );
  }
}

// EN: `pr_tool` call of one MR/PR: `glab` takes its own verbs, every other tool the `gh` shape.
// RU: Вызов `pr_tool` для одного MR/PR: `glab` принимает свои команды, любой другой инструмент - форму `gh`.
function mergeRequestArgv(
  input: PublishPlanInput,
  request: PublishMergeRequest,
): string[] {
  if (isGlabTool(input.prTool)) {
    return [
      input.prTool,
      "mr",
      "create",
      "--target-branch",
      request.target,
      "--source-branch",
      input.source,
      "--title",
      request.title,
      "--description",
      request.body,
    ];
  }
  return [
    input.prTool,
    "pr",
    "create",
    "--base",
    request.target,
    "--head",
    input.source,
    "--title",
    request.title,
    "--body",
    request.body,
  ];
}

/**
 * EN: Steps in execution order: push of the branch, push of the tag, one `pr_tool` call per MR/PR.
 * RU: Шаги в порядке выполнения: push ветки, push тега, по одному вызову `pr_tool` на каждый MR/PR.
 */
export function buildPublishPlan(input: PublishPlanInput): PublishStep[] {
  const steps: PublishStep[] = [
    {
      kind: "push-branch",
      argv: [
        "git",
        "push",
        input.remote,
        `refs/heads/${input.source}:refs/heads/${input.source}`,
      ],
    },
  ];
  if (input.tag !== undefined) {
    steps.push({
      kind: "push-tag",
      argv: ["git", "push", input.remote, `refs/tags/${input.tag}`],
    });
  }
  for (const request of input.mergeRequests) {
    steps.push({
      kind: "merge-request",
      argv: mergeRequestArgv(input, request),
      target: request.target,
    });
  }
  return steps;
}

// EN: Largest size of one argv element the kernel accepts on Linux (`MAX_ARG_STRLEN`), in bytes.
// RU: Наибольший размер одного элемента argv, который принимает ядро Linux (`MAX_ARG_STRLEN`), в байтах.
export const MAX_ARGV_ELEMENT_BYTES = 131072;

/**
 * EN: The first `merge-request` step with an argv element of `MAX_ARGV_ELEMENT_BYTES` bytes or more (UTF-8 length).
 * RU: Первый шаг `merge-request` с элементом argv размером `MAX_ARGV_ELEMENT_BYTES` байт или больше (длина в UTF-8).
 */
export function findOversizedStep(
  steps: readonly PublishStep[],
): { step: PublishStep; bytes: number } | undefined {
  for (const step of steps) {
    if (step.kind !== "merge-request") {
      continue;
    }
    for (const element of step.argv) {
      const bytes = Buffer.byteLength(element, "utf8");
      if (bytes >= MAX_ARGV_ELEMENT_BYTES) {
        return { step, bytes };
      }
    }
  }
  return undefined;
}

const SAFE = /^[A-Za-z0-9_@%+=:,./-]+$/;

/**
 * EN: The argv array as one POSIX shell line: unsafe elements are single-quoted.
 * RU: Массив argv как одна строка POSIX shell: небезопасные элементы берутся в одинарные кавычки.
 */
export function formatCommand(argv: readonly string[]): string {
  return argv
    .map((element) =>
      SAFE.test(element) ? element : `'${element.replaceAll("'", "'\\''")}'`,
    )
    .join(" ");
}
