// EN: Writers of the project and personal files for model discovery (comments and other keys preserved).
// RU: Запись файлов проекта и персональных настроек для обнаружения моделей (комментарии и прочие ключи сохраняются).
/* eslint-disable @typescript-eslint/no-unused-vars -- EN: stub bodies ignore their parameters until the implementation. RU: тела заглушек не используют параметры до реализации. */
import type { ClientProfile, LoaderOptions } from "../config/types.js";
import {
  NotImplementedError,
  type CandidateSet,
  type ProbeResult,
} from "./types.js";

/**
 * EN: Replaces `clients.<client>` of the project file by the profile.
 * RU: Заменяет `clients.<client>` файла проекта профилем.
 */
export function writeProjectDiscovery(
  _file: string,
  _client: string,
  _profile: ClientProfile,
  _options: LoaderOptions,
): Promise<void> {
  return Promise.reject(new NotImplementedError());
}

/**
 * EN: Updates `available_models` and `unavailable_models` of the personal file for the candidate set.
 * RU: Обновляет `available_models` и `unavailable_models` персонального файла для набора кандидатов.
 */
export function writePersonalAvailability(
  _file: string,
  _update: {
    candidates: readonly string[];
    available: readonly string[];
    unavailable: readonly string[];
  },
  _options: LoaderOptions,
): Promise<{ available_models: string[]; unavailable_models: string[] }> {
  return Promise.reject(new NotImplementedError());
}

/**
 * EN: Builds the profile of a client from candidates and optional probe results.
 * RU: Строит профиль клиента из кандидатов и необязательных результатов проверки.
 */
export function buildClientProfile(
  _candidates: CandidateSet,
  _probes: ReadonlyMap<string, ProbeResult> | null,
  _discoveredAt: string,
): ClientProfile {
  throw new NotImplementedError();
}
