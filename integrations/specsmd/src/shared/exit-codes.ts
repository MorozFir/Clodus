// EN: Process exit codes shared by the command line tools (design sections 3.7 and 7.3).
// RU: Коды завершения процессов, общие для утилит командной строки (разделы 3.7 и 7.3 дизайна).

/** EN: Success. RU: Успех. */
export const EXIT_OK = 0;
/** EN: Unexpected internal error. RU: Непредвиденная внутренняя ошибка. */
export const EXIT_ERROR = 1;
/** EN: Invalid arguments. RU: Неверные аргументы. */
export const EXIT_USAGE = 2;

/**
 * EN: Exit codes of `aidlc-sync`.
 * RU: Коды завершения `aidlc-sync`.
 */
export const SYNC_EXIT = {
  OK: 0,
  ERROR: 1,
  USAGE: 2,
  CONFLICT: 3,
  DRIFT: 4,
  PROVENANCE: 5,
  COLLISION: 6,
} as const;

/**
 * EN: Exit codes of `aidlc-gate`.
 * RU: Коды завершения `aidlc-gate`.
 */
export const GATE_EXIT = {
  PASS: 0,
  ERROR: 1,
  USAGE: 2,
  FAIL: 3,
  TAMPER: 4,
  CONFIG: 5,
  ESCALATE: 6,
  INVALID_INPUT: 7,
} as const;

/**
 * EN: Exit codes of `aidlc-git`.
 * RU: Коды завершения `aidlc-git`.
 */
export const GIT_EXIT = {
  OK: 0,
  ERROR: 1,
  USAGE: 2,
  REFUSED: 3,
  TAKEN: 4,
  INCOMPLETE: 5,
  CONFLICT: 6,
  CONFIG: 7,
} as const;

export type SyncExitCode = (typeof SYNC_EXIT)[keyof typeof SYNC_EXIT];
export type GateExitCode = (typeof GATE_EXIT)[keyof typeof GATE_EXIT];
export type GitExitCode = (typeof GIT_EXIT)[keyof typeof GIT_EXIT];
