// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
import type { GitConfig } from "../config/config.js";
/* eslint-disable @typescript-eslint/no-unused-vars, @typescript-eslint/require-await */
import type {
  OrcaClient,
  ProviderName,
  SelectedProvider,
  WorktreeProvider,
} from "./types.js";

// EN: Provider selection from the configuration and the state of the Orca runtime.
// RU: Выбор провайдера по конфигурации и состоянию среды Orca.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

export interface SelectOptions {
  readonly config: GitConfig;
  readonly orca: OrcaClient;
  /** EN: Repository root. RU: Корень репозитория. */
  readonly root: string;
}

/**
 * EN: Orca when configured and reachable; git otherwise, with the reason of the fallback.
 * RU: Orca, если настроен и доступен; иначе git с причиной перехода.
 */
export async function selectProvider(
  _options: SelectOptions,
): Promise<SelectedProvider> {
  throw new NotImplementedError();
}

/**
 * EN: The provider that created a recorded worktree, independent of the current configuration.
 * RU: Провайдер, создавший записанный worktree, независимо от текущей конфигурации.
 */
export function providerFor(
  _name: ProviderName,
  _options: SelectOptions,
): WorktreeProvider {
  throw new NotImplementedError();
}
