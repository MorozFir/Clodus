#!/usr/bin/env node
// EN: Front end of the `clodus` package: `--help`, `--version` and the subcommands install, upgrade, doctor, uninstall.
// RU: Входная точка пакета `clodus`: `--help`, `--version` и подкоманды install, upgrade, doctor, uninstall.
import { NotImplementedError } from "./manifest.js";

/**
 * EN: Runs the command line and returns the exit code: 0 success, 1 error, 2 usage error.
 * RU: Выполняет командную строку и возвращает код выхода: 0 успех, 1 ошибка, 2 ошибка использования.
 */
export function main(_argv: readonly string[]): number {
  throw new NotImplementedError("main");
}

process.exitCode = main(process.argv.slice(2));
