#!/usr/bin/env node
import { runMain } from "../shared/cli.js";
import { gitCliSpec } from "../git/cli.js";

// EN: Entry point of `aidlc-git`; the command specification lives in `src/git/cli.ts`.
// RU: Точка входа `aidlc-git`; описание команд находится в `src/git/cli.ts`.
await runMain(gitCliSpec);
