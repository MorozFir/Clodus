// EN: Orchestration of `aidlc-models discover`: candidates, optional probe, project or personal write.
// RU: Оркестрация `aidlc-models discover`: кандидаты, необязательная проверка, запись проекта или персональных настроек.
/* eslint-disable @typescript-eslint/no-unused-vars -- EN: stub bodies ignore their parameters until the implementation. RU: тела заглушек не используют параметры до реализации. */
import { NotImplementedError } from "./types.js";

export const DISCOVER_EXIT = { OK: 0, PROBE_FAILED: 4, CONFIG: 5 } as const;

export interface DiscoveryOutcome {
  readonly exitCode: number;
  readonly client: string;
  readonly mode: "project" | "personal";
  readonly file: string;
  readonly candidates: {
    id: string;
    tiers: string[];
    source: string;
    probe: string;
  }[];
  readonly failed: string[];
  readonly notes: string[];
}

/**
 * EN: Runs discovery for a client and writes the result.
 * RU: Выполняет обнаружение моделей клиента и записывает результат.
 */
export function runDiscovery(_options: {
  cwd: string;
  client: string;
  candidatesFile?: string;
  probe: boolean;
  personal: boolean;
  available?: readonly string[];
  now?: () => Date;
}): Promise<DiscoveryOutcome> {
  return Promise.reject(new NotImplementedError());
}
