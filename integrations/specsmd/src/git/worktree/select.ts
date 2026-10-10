import { dirname, resolve } from "node:path";
import type { GitConfig } from "../config/config.js";
import { createGitProvider } from "./git-provider.js";
import { createOrcaProvider } from "./orca-provider.js";
import type {
  OrcaClient,
  ProviderName,
  SelectedProvider,
  WorktreeProvider,
} from "./types.js";

// EN: Provider selection from the configuration and the state of the Orca runtime.
// RU: Выбор провайдера по конфигурации и состоянию среды Orca.

export interface SelectOptions {
  readonly config: GitConfig;
  readonly orca: OrcaClient;
  /** EN: Repository root. RU: Корень репозитория. */
  readonly root: string;
}

/**
 * EN: Directory of the git provider: `worktree_root` (relative to the repository), else the parent of the repository.
 * RU: Каталог провайдера git: `worktree_root` (относительно репозитория), иначе родитель репозитория.
 */
export function gitWorktreeRoot(options: SelectOptions): string {
  return options.config.worktree_root === null
    ? dirname(options.root)
    : resolve(options.root, options.config.worktree_root);
}

/**
 * EN: The provider that created a recorded worktree, independent of the current configuration.
 * RU: Провайдер, создавший записанный worktree, независимо от текущей конфигурации.
 */
export function providerFor(
  name: ProviderName,
  options: SelectOptions,
): WorktreeProvider {
  return name === "orca"
    ? createOrcaProvider({ root: options.root, orca: options.orca })
    : createGitProvider({
        root: options.root,
        worktreeRoot: gitWorktreeRoot(options),
      });
}

/**
 * EN: Orca when configured and reachable; git otherwise, with the reason of the fallback.
 * RU: Orca, если настроен и доступен; иначе git с причиной перехода.
 */
export async function selectProvider(
  options: SelectOptions,
): Promise<SelectedProvider> {
  if (options.config.worktree_provider === "git") {
    return {
      provider: providerFor("git", options),
      fallback: "worktree_provider is git in memory-bank/git.yaml",
    };
  }
  let reason: string;
  try {
    const status = await options.orca.status();
    if (status.reachable) {
      return { provider: providerFor("orca", options) };
    }
    reason = `Orca runtime is unreachable: ${status.reason ?? "no reason reported"}`;
  } catch (error) {
    reason = `Orca runtime check failed: ${error instanceof Error ? error.message : String(error)}`;
  }
  return { provider: providerFor("git", options), fallback: reason };
}
