// EN: Layout of the runtime artifacts of a verified bolt (design 4.9).
// RU: Расположение рабочих артефактов проверяемого болта (дизайн 4.9).
import { join, relative, sep } from "node:path";
import { UsageError } from "../../shared/errors.js";
import type { Role } from "../ledger/types.js";

export interface BoltPaths {
  readonly root: string;
  readonly bolt: string;
  readonly boltDir: string;
  readonly boltFile: string;
  readonly verificationDir: string;
  readonly statePath: string;
  readonly ledgerPath: string;
  readonly lockPath: string;
  readonly conflictsPath: string;
  readonly gatesDir: string;
  readonly testPlanPath: string;
  readonly reviewFindingsPath: string;
}

const BOLT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * EN: Rejects ids that are not kebab-case slugs, so no path can leave `memory-bank/bolts/`.
 * RU: Отклоняет идентификаторы, не являющиеся kebab-case, чтобы путь не вышел за `memory-bank/bolts/`.
 */
export function assertBoltId(bolt: string): void {
  if (!BOLT_ID.test(bolt)) {
    throw new UsageError(
      `invalid bolt id "${bolt}": expected a kebab-case slug such as "indexer-core-chunking"`,
    );
  }
}

export function boltPaths(root: string, bolt: string): BoltPaths {
  assertBoltId(bolt);
  const boltDir = join(root, "memory-bank", "bolts", bolt);
  const verificationDir = join(boltDir, "verification");
  return {
    root,
    bolt,
    boltDir,
    boltFile: join(boltDir, "bolt.md"),
    verificationDir,
    statePath: join(verificationDir, "state.json"),
    ledgerPath: join(verificationDir, "findings.json"),
    lockPath: join(verificationDir, "test-lock.json"),
    conflictsPath: join(verificationDir, "conflicts.json"),
    gatesDir: join(verificationDir, "gates"),
    testPlanPath: join(boltDir, "vc-02-test-plan.md"),
    reviewFindingsPath: join(boltDir, "review-findings.md"),
  };
}

export function roundDir(paths: BoltPaths, round: number): string {
  return join(paths.verificationDir, `round-${String(round)}`);
}

export function roleReportPath(
  paths: BoltPaths,
  round: number,
  role: Role,
): string {
  return join(roundDir(paths, round), `${role}.json`);
}

// EN: Path of a file relative to the repository root, with POSIX separators.
// RU: Путь файла относительно корня репозитория с разделителями POSIX.
export function toRepoPath(root: string, absolute: string): string {
  return relative(root, absolute).split(sep).join("/");
}
