#!/usr/bin/env node
import { runModelsCli } from "../models/cli/main.js";

// EN: Entry point of `aidlc-models`; the command specification lives in `src/models/cli/main.ts`.
// RU: Точка входа `aidlc-models`; описание команд находится в `src/models/cli/main.ts`.
process.exitCode = await runModelsCli(process.argv.slice(2));
