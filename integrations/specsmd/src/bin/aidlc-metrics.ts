#!/usr/bin/env node
import { runMetricsCli } from "../metrics/cli/main.js";

// EN: Entry point of `aidlc-metrics`; the command specification lives in `src/metrics/cli/main.ts`.
// RU: Точка входа `aidlc-metrics`; описание команд находится в `src/metrics/cli/main.ts`.
process.exitCode = await runMetricsCli(process.argv.slice(2));
