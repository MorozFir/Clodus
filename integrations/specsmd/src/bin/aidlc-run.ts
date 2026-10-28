#!/usr/bin/env node
import { runRunCli } from "../run/cli.js";

// EN: Entry point of `aidlc-run`; the command specification lives in `src/run/cli.ts`.
// RU: Точка входа `aidlc-run`; описание команд находится в `src/run/cli.ts`.
process.exitCode = await runRunCli(process.argv.slice(2));
