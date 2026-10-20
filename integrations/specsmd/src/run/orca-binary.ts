// EN: The single Orca binary resolver and the Orca probe of `aidlc-run start`.
// RU: Единственное разрешение программы Orca и проверка Orca для `aidlc-run start`.
import {
  NotImplementedError,
  type Env,
  type OrcaProbeResult,
  type RunExec,
} from "./types.js";

// EN: Timeout of one probe step in milliseconds.
// RU: Тайм-аут одного шага проверки в миллисекундах.
export const PROBE_TIMEOUT_MS = 5000;

/**
 * EN: Orca binary of the session (stub).
 * RU: Программа Orca для сессии (заглушка).
 */
export function resolveOrcaBinary(
  _env: Env,
  _platform: NodeJS.Platform = process.platform,
): string {
  throw new NotImplementedError("resolveOrcaBinary");
}

export interface ProbeOptions {
  readonly env: Env;
  readonly platform?: NodeJS.Platform;
  readonly cwd?: string;
  readonly exec?: RunExec;
}

/**
 * EN: Probes the resolved Orca binary once; never throws (stub).
 * RU: Один раз проверяет разрешенную программу Orca; не бросает исключений (заглушка).
 */
export function probeOrca(_options: ProbeOptions): Promise<OrcaProbeResult> {
  return Promise.reject(new NotImplementedError("probeOrca"));
}
