#!/usr/bin/env node
import { runMain } from "../shared/cli.js";
import { syncCliSpec } from "../vendor/cli.js";

// EN: Entry point of `aidlc-sync`; the command specification lives in `src/vendor/cli.ts`.
// RU: Точка входа `aidlc-sync`; описание команд находится в `src/vendor/cli.ts`.
await runMain(syncCliSpec);
