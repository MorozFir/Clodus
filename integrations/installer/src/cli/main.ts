#!/usr/bin/env node
// EN: Front end of the `clodus` package: `--help`, `--version` and the subcommands install, upgrade, doctor, uninstall.
// RU: Входная точка пакета `clodus`: `--help`, `--version` и подкоманды install, upgrade, doctor, uninstall.
import { packageVersion } from "./version.js";

const SUBCOMMANDS: readonly string[] = [
  "install",
  "upgrade",
  "doctor",
  "uninstall",
];

const USAGE = `Usage: clodus <command> [options]

Commands:
  install    Install the toolkit
  upgrade    Upgrade an installation
  doctor     Check an installation
  uninstall  Remove the system installation

Options:
  --help     Print this help
  --version  Print the package version
`;

/**
 * EN: Runs the command line and returns the exit code: 0 success, 1 error, 2 usage error.
 * RU: Выполняет командную строку и возвращает код выхода: 0 успех, 1 ошибка, 2 ошибка использования.
 */
export function main(argv: readonly string[]): number {
  const [first, ...rest] = argv;
  if (first === undefined) {
    process.stderr.write(USAGE);
    return 2;
  }
  if (first === "--help" && rest.length === 0) {
    process.stdout.write(USAGE);
    return 0;
  }
  if (first === "--version" && rest.length === 0) {
    process.stdout.write(`${packageVersion()}\n`);
    return 0;
  }
  if (SUBCOMMANDS.includes(first)) {
    if (rest.includes("--help")) {
      process.stdout.write(USAGE);
      return 0;
    }
    process.stderr.write(`clodus: ${first} is not implemented yet\n`);
    return 1;
  }
  const word = first === "--help" || first === "--version" ? rest[0] : first;
  process.stderr.write(`clodus: unknown argument ${word ?? first}\n${USAGE}`);
  return 2;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`clodus: ${message}\n`);
  process.exitCode = 1;
}
