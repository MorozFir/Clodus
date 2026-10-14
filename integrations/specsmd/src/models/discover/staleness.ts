// EN: Discovery warnings of `doctor`: stale or missing discovery and launches that failed with an unknown model.
// RU: Предупреждения `doctor` об обнаружении: устаревшее или отсутствующее обнаружение и запуски с неизвестной моделью.
/* eslint-disable @typescript-eslint/no-unused-vars -- EN: stub bodies ignore their parameters until the implementation. RU: тела заглушек не используют параметры до реализации. */
import type { ProjectRules } from "../config/types.js";
import { NotImplementedError } from "./types.js";

export const DEFAULT_MAX_AGE_DAYS = 30;

/**
 * EN: Warnings about the discovery of the client; `now` is a timestamp in milliseconds.
 * RU: Предупреждения об обнаружении моделей клиента; `now` - метка времени в миллисекундах.
 */
export function discoveryWarnings(_input: {
  root: string;
  project: ProjectRules;
  client: string;
  now?: number;
}): Promise<string[]> {
  return Promise.reject(new NotImplementedError());
}

/**
 * EN: Models of run records whose launch failed with an unknown-model error.
 * RU: Модели из записей запусков, где запуск завершился ошибкой неизвестной модели.
 */
export function readUnknownModelFailures(
  _root: string,
): Promise<{ model: string; client: string | null; file: string }[]> {
  return Promise.reject(new NotImplementedError());
}
