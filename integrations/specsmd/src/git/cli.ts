import type { CliSpec } from "../shared/cli.js";

// EN: Command specification of `aidlc-git`: subcommand tree, options and result schema.
// RU: Описание команд `aidlc-git`: дерево подкоманд, опции и схема результата.

/**
 * EN: Command line specification of `aidlc-git`; command data goes under `result`, refusals under `problems`.
 * RU: Описание командной строки `aidlc-git`; данные команды помещаются в `result`, отказы - в `problems`.
 */
export const gitCliSpec: CliSpec = {
  name: "aidlc-git",
  summary: "",
  resultSchema: "aidlc-git-result/v1",
  commands: [],
};
