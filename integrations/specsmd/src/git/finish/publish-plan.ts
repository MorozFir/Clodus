import { basename } from "node:path";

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

// EN: `pr_tool` call of one MR/PR: `glab` takes its own verbs, every other tool the `gh` shape.
// RU: Вызов `pr_tool` для одного MR/PR: `glab` принимает свои команды, любой другой инструмент - форму `gh`.
function mergeRequestArgv(
  input: PublishPlanInput,
  request: PublishMergeRequest,
): string[] {
  if (basename(input.prTool) === "glab") {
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
    "--body-file",
    request.file,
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
