// EN: Command line `aidlc-models`: command specification and the in-process runner.
// RU: Командная строка `aidlc-models`: описание команд и запуск внутри процесса.
import { runCli, type CliIo, type CliSpec } from "../../shared/cli.js";
import { delegateCommand } from "../delegate/command.js";
import { complexityCommand } from "./complexity.js";
import { discoverCommand } from "./discover.js";
import { doctorCommand } from "./doctor.js";
import { freezeCommand } from "./freeze.js";
import { resolveCommand } from "./resolve.js";
import { runRecordsCommands } from "../runs/commands.js";

// EN: Specification with the `resolve` JSON either inside the shared envelope or as the bare assignment.
// RU: Описание, в котором JSON команды `resolve` либо в общей оболочке, либо само назначение.
function buildSpec(rawResolve: boolean): CliSpec {
  return {
    name: "aidlc-models",
    summary: "Model selection for the delivery stages",
    resultSchema: "aidlc-models-result/v1",
    commands: [
      resolveCommand(rawResolve),
      freezeCommand,
      complexityCommand,
      doctorCommand,
      discoverCommand,
      delegateCommand,
      ...runRecordsCommands,
    ],
  };
}

export const modelsCliSpec: CliSpec = buildSpec(false);

/**
 * EN: Runs one command line with the given streams, environment and working directory; returns the exit code.
 * EN: `resolve --json` prints the assignment itself (keys sorted), not the shared result envelope.
 * RU: Выполняет одну командную строку с заданными потоками, окружением и рабочим каталогом; возвращает код завершения.
 * RU: `resolve --json` печатает само назначение (ключи отсортированы), а не общую оболочку результата.
 */
export function runModelsCli(
  argv: readonly string[],
  io?: CliIo,
): Promise<number> {
  const raw = argv[0] === "resolve" && argv.includes("--json");
  return raw
    ? runCli(
        buildSpec(true),
        argv.filter((token) => token !== "--json"),
        io,
      )
    : runCli(modelsCliSpec, argv, io);
}
