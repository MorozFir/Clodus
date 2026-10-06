#!/usr/bin/env node
import { runMain } from "../shared/cli.js";
import { createGateCli } from "../gate/loop/gate-cli.js";

// EN: Entry point of `aidlc-gate`; the command specification lives in `src/gate/loop/gate-cli.ts`.
// RU: Точка входа `aidlc-gate`; описание команд находится в `src/gate/loop/gate-cli.ts`.
await runMain(createGateCli());
