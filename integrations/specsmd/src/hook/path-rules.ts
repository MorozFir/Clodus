// EN: Rule table of design 6.3 for one canonical path of the work tree.
// RU: Таблица правил дизайна 6.3 для одного канонического пути рабочего дерева.
import { globMatchAny } from "../shared/glob.js";
import { LENSES } from "../gate/ledger/types.js";
import type { GuardView } from "./active.js";
import {
  ALLOW,
  TEST_PHASES,
  deny,
  type Decision,
  type ReadOnlyRole,
} from "./types.js";

// EN: Who writes: `agentId` is set inside a delegated role run; `role` is the read-only role of its type, `null` for the main
// EN: session, worker roles and unknown types.
// RU: Кто пишет: `agentId` задан внутри делегированного запуска роли; `role` - роль только для чтения по его типу, `null` для основной
// RU: сессии, рабочих ролей и неизвестных типов.
export interface Caller {
  readonly agentId: string | undefined;
  readonly role: ReadOnlyRole | null;
}

const FINDING_ID = "f-[0-9a-f]{12}(?:-r[0-9]+)?";
const VERDICT_FILE = new RegExp(
  `^round-([0-9]+)/triage/${FINDING_ID}\\.(?:${LENSES.join("|")})\\.json$`,
);

function verificationDir(view: GuardView): string {
  return `memory-bank/bolts/${view.bolt}/verification`;
}

/**
 * EN: True when the path is the directory `verification/` of the bolt or lies below it.
 * RU: True, если путь - каталог `verification/` болта или лежит внутри него.
 */
export function inVerificationDir(view: GuardView, rel: string): boolean {
  const dir = verificationDir(view);
  return rel === dir || rel.startsWith(`${dir}/`);
}

/**
 * EN: True when `rel` is an ancestor of the verification directory (or the root): removing it removes the directory.
 * RU: True, если `rel` - предок каталога verification (или корень): его удаление удаляет каталог.
 */
export function containsVerificationDir(view: GuardView, rel: string): boolean {
  return rel === "" || verificationDir(view).startsWith(`${rel}/`);
}

// EN: The output of a verifier or refuter role in the phase that expects it.
// RU: Выходной файл роли верификатора или рефьютера в той фазе, которая его ждет.
function isOwnOutput(view: GuardView, rel: string, caller: Caller): boolean {
  const { role } = caller;
  if (role === null) {
    return false;
  }
  const expectedPhase = role === "refuter" ? "triaging" : "verifying";
  if (view.phase !== expectedPhase) {
    return false;
  }
  const dir = verificationDir(view);
  if (caller.agentId !== undefined) {
    const entry = Object.hasOwn(view.pendingOutputs, caller.agentId)
      ? view.pendingOutputs[caller.agentId]
      : undefined;
    if (entry?.role === role && entry.output === rel) {
      return true;
    }
  }
  if (role === "refuter") {
    if (!rel.startsWith(`${dir}/`)) {
      return false;
    }
    const match = VERDICT_FILE.exec(rel.slice(dir.length + 1));
    return match?.[1] === String(view.round);
  }
  return rel === `${dir}/round-${String(view.round)}/${role}.json`;
}

/**
 * EN: True when the phase locks test files (every phase except the two that author tests).
 * RU: True, если фаза блокирует тестовые файлы (все фазы, кроме двух, где пишутся тесты).
 */
export function testsGuarded(view: GuardView): boolean {
  return !TEST_PHASES.includes(view.phase);
}

/**
 * EN: Decision for a write to `relPath` (relative to the work tree, POSIX) by `caller` under the state of one bolt.
 * RU: Решение о записи в `relPath` (относительно рабочего дерева, POSIX) вызывающей стороной при состоянии одного болта.
 */
export function checkWritePath(
  view: GuardView,
  relPath: string,
  caller: Caller,
): Decision {
  const prefix = `bolt ${view.bolt}: `;
  if (inVerificationDir(view, relPath)) {
    if (isOwnOutput(view, relPath, caller)) {
      return ALLOW;
    }
    if (caller.role === null) {
      return deny(
        `${prefix}${relPath} is managed by aidlc-gate; change it only through aidlc-gate commands`,
      );
    }
  }
  if (caller.role !== null) {
    return deny(
      `${prefix}the ${caller.role} role may write only its own output file (round report or verdict of the current round); ${relPath} is not it`,
    );
  }
  const isTest = globMatchAny(view.testGlobs, relPath);
  if (isTest && testsGuarded(view)) {
    return deny(
      `${prefix}${relPath} is a locked test file in phase ${view.phase}; tests change only in test-authoring and extending-tests. ` +
        `If the test contradicts the stories, report it: aidlc-gate conflict --bolt ${view.bolt} --test <test-id> --ref <criterion> --reason <text>`,
    );
  }
  if (
    !isTest &&
    TEST_PHASES.includes(view.phase) &&
    globMatchAny(view.productionGlobs, relPath) &&
    !globMatchAny(view.stubFiles, relPath)
  ) {
    return deny(
      `${prefix}${relPath} is a production file; in phase ${view.phase} only declared stub files (stub_files) may change`,
    );
  }
  return ALLOW;
}

/**
 * EN: Decision for removing or renaming `relPath`, which may be a directory: also checks a hypothetical file inside it and
 * EN: the ancestors of the verification directory.
 * RU: Решение об удалении или переименовании `relPath`, который может быть каталогом: проверяет также гипотетический
 * RU: файл внутри него и предков каталога verification.
 */
export function checkRemovalPath(
  view: GuardView,
  relPath: string,
  caller: Caller,
): Decision {
  if (containsVerificationDir(view, relPath)) {
    return deny(
      `bolt ${view.bolt}: ${relPath === "" ? "the work tree" : relPath} contains ${verificationDir(view)}, which is managed by aidlc-gate`,
    );
  }
  const direct = checkWritePath(view, relPath, caller);
  if (direct.kind === "deny") {
    return direct;
  }
  return checkWritePath(view, `${relPath}/x`, caller);
}
