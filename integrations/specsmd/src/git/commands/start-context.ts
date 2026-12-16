import { existsSync } from "node:fs";
import { join } from "node:path";
import type { CommandContext } from "../../shared/cli.js";
import { formatError } from "../../shared/errors.js";
import type { Logger } from "../../shared/log.js";
import { type GitConfig, loadGitConfig } from "../config/config.js";
import { RefusalError } from "../errors.js";
import type { PrRunner } from "../finish/delivery-report.js";
import {
  isStateV2,
  readGitBlock,
  unconvertedIntentMessage,
  type GitBlock,
} from "../state/git-state.js";
import { createOrcaClient, OrcaCreateError } from "../worktree/orca-client.js";
import { defaultGitRun } from "../worktree/git-run.js";
import { gitWorktreePath } from "../worktree/git-provider.js";
import {
  gitWorktreeRoot,
  providerFor,
  selectProvider,
  type SelectOptions,
} from "../worktree/select.js";
import type {
  OrcaClient,
  WorktreeProvider,
  WorktreeRecord,
  WorktreeRequest,
} from "../worktree/types.js";
import { repositoryRoot } from "./common.js";

// EN: Dependencies and helpers shared by the commands that create branches and worktrees.
// RU: Зависимости и вспомогательные функции команд, создающих ветки и worktree.

export interface GitCliDeps {
  /** EN: Orca client; the real client that runs `orca` by default. RU: Клиент Orca; по умолчанию настоящий клиент, запускающий `orca`. */
  readonly orca?: OrcaClient;
  /** EN: Clock of the git events and of the CI wait; the system clock by default. RU: Часы событий git и ожидания CI; по умолчанию системные. */
  readonly now?: () => Date;
  /** EN: Runner of every `pr_tool` call; the real program by default. RU: Исполнитель каждого вызова `pr_tool`; по умолчанию настоящая программа. */
  readonly prRunner?: PrRunner;
  /** EN: Pause between two polls of the CI checks; a timer by default. RU: Пауза между двумя опросами проверок CI; по умолчанию таймер. */
  readonly sleep?: (ms: number) => Promise<void>;
}

export interface StartEnvironment {
  readonly root: string;
  readonly config: GitConfig;
  readonly orca: OrcaClient;
  readonly now: () => Date;
  readonly logger: Logger;
}

/**
 * EN: Repository root and validated configuration; a target branch or remote that git refuses is a configuration error
 * EN: (exit 7) raised by `loadGitConfig` before any git side effect.
 * RU: Корень репозитория и проверенная конфигурация; имя целевой ветки или remote, отвергнутое git, - ошибка
 * RU: конфигурации (код 7), вызываемая `loadGitConfig` до любого побочного эффекта git.
 */
export async function openEnvironment(
  context: CommandContext,
  deps: GitCliDeps,
): Promise<StartEnvironment> {
  const root = await repositoryRoot(context);
  const config = await loadGitConfig(root);
  return {
    root,
    config,
    orca: deps.orca ?? createOrcaClient({ cwd: root }),
    now: deps.now ?? ((): Date => new Date()),
    logger: context.logger,
  };
}

/**
 * EN: Guidance of the removed stage forms (`stage start`, `integrate --stage`): inception and operations are committed
 * EN: on the topic branch; `intent` is named when it is a valid id, otherwise a placeholder.
 * RU: Подсказка удаленных форм стадий (`stage start`, `integrate --stage`): inception и operations коммитятся в ветку
 * RU: topic; `intent` называется, если это допустимый id, иначе заполнитель.
 */
export function stageBranchesRemoved(intent: string | undefined): string {
  const id =
    intent !== undefined && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(intent)
      ? intent
      : "<intent-id>";
  return `stage branches no longer exist: commit the stage on the topic branch of the intent with aidlc-git commit --intent ${id} --stage inception|operations --summary <text>`;
}

/**
 * EN: Timestamp of a git event: ISO 8601 UTC with seconds precision.
 * RU: Время события git: ISO 8601 UTC с точностью до секунд.
 */
export function eventTimestamp(environment: StartEnvironment): string {
  return environment
    .now()
    .toISOString()
    .replace(/\.\d{3}Z$/, "Z");
}

/**
 * EN: True when the full ref exists in the repository.
 * RU: Истина, если полная ссылка существует в репозитории.
 */
export async function refExists(root: string, ref: string): Promise<boolean> {
  const result = await defaultGitRun(
    ["rev-parse", "--verify", "--quiet", ref],
    {
      cwd: root,
    },
  );
  return result.status === 0;
}

/**
 * EN: True when the branch exists locally or as a remote-tracking branch of the remote.
 * RU: Истина, если ветка существует локально или как remote-tracking ветка удаленного репозитория.
 */
export async function branchTaken(
  environment: StartEnvironment,
  branch: string,
): Promise<boolean> {
  return (
    (await refExists(environment.root, `refs/heads/${branch}`)) ||
    (await refExists(
      environment.root,
      `refs/remotes/${environment.config.remote}/${branch}`,
    ))
  );
}

/**
 * EN: The git block of `requirements.md` of an intent in the work tree; an unknown intent, and an intent without a block
 * EN: of schema `aidlc-git-state/v2`, are refused (exit 3), the latter with the instruction to convert its git block.
 * RU: Блок git файла `requirements.md` интента в рабочем дереве; неизвестный интент и интент без блока схемы
 * RU: `aidlc-git-state/v2` отклоняются (код 3), последний - с указанием преобразовать его блок git.
 */
export async function readIntentGit(
  environment: StartEnvironment,
  intent: string,
): Promise<{ block: GitBlock; topic: string }> {
  const file = join(
    environment.root,
    "memory-bank",
    "intents",
    intent,
    "requirements.md",
  );
  let block: GitBlock | undefined;
  try {
    block = await readGitBlock(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new RefusalError(
        `intent ${intent} not found: ${file} does not exist`,
        { cause: error },
      );
    }
    throw error;
  }
  if (!isStateV2(block)) {
    throw new RefusalError(unconvertedIntentMessage(intent));
  }
  const topic = block["topic_branch"];
  if (topic === undefined || topic === null || topic === "") {
    throw new RefusalError(
      `intent ${intent}: the git block of requirements.md has no topic_branch`,
    );
  }
  return { block, topic };
}

/**
 * EN: The provider of one command run. A reachable Orca runtime whose `create` fails before a worktree exists is
 * EN: replaced by the git provider with the reason logged, but only before this run created anything; a failed
 * EN: verification of an Orca result is never replaced.
 * RU: Провайдер одного запуска команды. Доступная среда Orca, у которой `create` не удался до появления worktree,
 * RU: заменяется провайдером git с записью причины в лог, но только пока запуск ничего не создал; неудачная проверка
 * RU: результата Orca не заменяется никогда.
 */
export class ProviderSession {
  private created = false;

  private constructor(
    private current: WorktreeProvider,
    private readonly environment: StartEnvironment,
  ) {}

  static async open(environment: StartEnvironment): Promise<ProviderSession> {
    const selected = await selectProvider(selectOptions(environment));
    if (selected.fallback === undefined) {
      environment.logger.info("worktree provider: orca");
    } else if (environment.config.worktree_provider === "orca") {
      environment.logger.warn(`worktree provider: git (${selected.fallback})`);
    } else {
      environment.logger.info(`worktree provider: git (${selected.fallback})`);
    }
    return new ProviderSession(selected.provider, environment);
  }

  get name(): WorktreeProvider["name"] {
    return this.current.name;
  }

  /**
   * EN: Refuses (exit 3) when a branch would get an existing directory below the git provider root.
   * RU: Отказывает (код 3), если для ветки уже есть каталог в корне провайдера git.
   */
  assertPathsFree(branches: readonly string[]): void {
    if (this.current.name !== "git") {
      return;
    }
    const worktreeRoot = gitWorktreeRoot(selectOptions(this.environment));
    for (const branch of branches) {
      const path = gitWorktreePath(worktreeRoot, branch);
      if (existsSync(path)) {
        throw new RefusalError(
          `worktree path ${path} of branch ${branch} already exists`,
        );
      }
    }
  }

  async create(request: WorktreeRequest): Promise<WorktreeRecord> {
    try {
      const record = await this.current.create(request);
      this.created = true;
      return record;
    } catch (error) {
      if (
        this.created ||
        this.current.name !== "orca" ||
        !(error instanceof OrcaCreateError)
      ) {
        throw error;
      }
      this.environment.logger.warn(
        `worktree provider: git (Orca create failed: ${formatError(error)})`,
      );
      this.current = providerFor("git", selectOptions(this.environment));
      const record = await this.current.create(request);
      this.created = true;
      return record;
    }
  }

  /**
   * EN: Removes a worktree through the provider that created it, after the ancestor check against `target`.
   * RU: Удаляет worktree через создавший его провайдер после проверки предка относительно `target`.
   */
  remove(record: WorktreeRecord, target: string): Promise<void> {
    return providerFor(record.provider, selectOptions(this.environment)).remove(
      record,
      { target },
    );
  }
}

function selectOptions(environment: StartEnvironment): SelectOptions {
  return {
    config: environment.config,
    orca: environment.orca,
    root: environment.root,
  };
}
