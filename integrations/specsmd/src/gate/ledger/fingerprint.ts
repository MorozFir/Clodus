import { sha256Hex, shortId } from "../../shared/hash.js";
import { canonicalJson } from "./canonical.js";
import {
  REPORTERS,
  maxSeverity,
  severityRank,
  type BaselineState,
  type FindingBody,
  type Reporter,
  type Severity,
} from "./types.js";

// EN: Stable fingerprints, groups, deduplication and baseline states of findings (design 8.2, 8.4).
// RU: Стабильные отпечатки, группы, дедупликация и базовые состояния замечаний (дизайн 8.2, 8.4).

export interface Candidate {
  id: string;
  fingerprint: string;
  group: string;
  reporters: Reporter[];
  severity: Severity;
  confidence: number;
  body: FindingBody;
}

export interface BaselineEntry {
  fingerprint: string;
  group: string;
  severity: Severity;
}

/**
 * EN: Collapses runs of whitespace to one space and trims.
 * RU: Сворачивает последовательности пробельных символов в один пробел и обрезает края.
 */
export function normalizeSnippet(snippet: string): string {
  return snippet.replace(/\s+/gu, " ").trim();
}

/**
 * EN: `sha256(category|file|symbol|normalized_snippet)`; line numbers are excluded so ids survive edits.
 * RU: `sha256(category|file|symbol|normalized_snippet)`; номера строк не входят, поэтому идентификаторы переживают правки.
 */
export function fingerprintOf(body: FindingBody): string {
  const { file, symbol, snippet } = body.location;
  return sha256Hex(
    [body.category, file, symbol, normalizeSnippet(snippet)].join("|"),
  );
}

/**
 * EN: `f-` plus the first 12 hex digits of the fingerprint.
 * RU: `f-` и первые 12 hex-символов отпечатка.
 */
export function findingId(fingerprint: string): string {
  return `f-${shortId(fingerprint, 12)}`;
}

/**
 * EN: `sha256(file|symbol|normalized_snippet)[:12]`: findings of different categories at one location share a group.
 * RU: `sha256(file|symbol|normalized_snippet)[:12]`: замечания разных категорий в одном месте имеют общую группу.
 */
export function groupOf(body: FindingBody): string {
  const { file, symbol, snippet } = body.location;
  return shortId(
    sha256Hex([file, symbol, normalizeSnippet(snippet)].join("|")),
    12,
  );
}

function reporterIndex(reporter: Reporter): number {
  return REPORTERS.indexOf(reporter);
}

/**
 * EN: Merges findings with the same fingerprint into one record: all reporters, maximum severity and confidence.
 *     The result is sorted by id and does not depend on the input order.
 * RU: Объединяет замечания с одним отпечатком в одну запись: все источники, максимальные серьезность и уверенность.
 *     Результат отсортирован по id и не зависит от порядка входа.
 */
export function dedupeFindings(
  items: readonly { role: Reporter; finding: FindingBody }[],
): Candidate[] {
  const byFingerprint = new Map<
    string,
    { role: Reporter; finding: FindingBody }[]
  >();
  for (const item of items) {
    const fingerprint = fingerprintOf(item.finding);
    const list = byFingerprint.get(fingerprint);
    if (list === undefined) {
      byFingerprint.set(fingerprint, [item]);
    } else {
      list.push(item);
    }
  }
  const candidates: Candidate[] = [];
  for (const [fingerprint, group] of byFingerprint) {
    const ranked = [...group].sort(
      (a, b) =>
        severityRank(a.finding.severity) - severityRank(b.finding.severity) ||
        reporterIndex(a.role) - reporterIndex(b.role) ||
        b.finding.confidence - a.finding.confidence ||
        canonicalJson(a.finding).localeCompare(canonicalJson(b.finding), "en"),
    );
    const best = ranked[0];
    if (best === undefined) {
      continue;
    }
    const reporters = [...new Set(group.map((item) => item.role))].sort(
      (a, b) => reporterIndex(a) - reporterIndex(b),
    );
    const severity = group.reduce<Severity>(
      (acc, item) => maxSeverity(acc, item.finding.severity),
      best.finding.severity,
    );
    const confidence = Math.max(
      ...group.map((item) => item.finding.confidence),
    );
    const body = structuredClone(best.finding);
    body.severity = severity;
    body.confidence = confidence;
    if (group.every((item) => item.finding.evidence_mismatch === true)) {
      body.evidence_mismatch = true;
    } else {
      delete body.evidence_mismatch;
    }
    candidates.push({
      id: findingId(fingerprint),
      fingerprint,
      group: groupOf(best.finding),
      reporters,
      severity,
      confidence,
      body,
    });
  }
  return candidates.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/**
 * EN: SARIF-style baseline states of the current round against the previous one: `unchanged` (same fingerprint and
 *     severity), `updated` (same fingerprint with another severity, or the group of a vanished fingerprint),
 *     `new`; `absent` lists previous fingerprints that were not reported again.
 * RU: Базовые состояния текущего раунда относительно предыдущего в духе SARIF: `unchanged` (тот же отпечаток и
 *     серьезность), `updated` (тот же отпечаток с другой серьезностью либо группа исчезнувшего отпечатка), `new`;
 *     `absent` - отпечатки прошлого раунда, о которых больше не сообщили.
 */
export function baselineStates(
  previous: readonly BaselineEntry[],
  current: readonly BaselineEntry[],
): { states: Map<string, BaselineState>; absent: string[] } {
  const currentFingerprints = new Set(
    current.map((entry) => entry.fingerprint),
  );
  const previousByFingerprint = new Map(
    previous.map((entry) => [entry.fingerprint, entry]),
  );
  const vanishedGroups = new Set(
    previous
      .filter((entry) => !currentFingerprints.has(entry.fingerprint))
      .map((entry) => entry.group),
  );
  const states = new Map<string, BaselineState>();
  for (const entry of current) {
    const before = previousByFingerprint.get(entry.fingerprint);
    if (before !== undefined) {
      states.set(
        entry.fingerprint,
        before.severity === entry.severity ? "unchanged" : "updated",
      );
    } else {
      states.set(
        entry.fingerprint,
        vanishedGroups.has(entry.group) ? "updated" : "new",
      );
    }
  }
  const absent = previous
    .filter((entry) => !currentFingerprints.has(entry.fingerprint))
    .map((entry) => entry.fingerprint)
    .sort();
  return { states, absent };
}
