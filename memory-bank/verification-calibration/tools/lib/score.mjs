// EN: Scoring rules of the calibration run: matching findings to expected defects, run outcome, per-role metrics,
// EN: pass^k and refuter agreement (runbook "Scoring"). Pure functions; no file access.
// RU: Правила подсчета калибровки: сопоставление находок с ожидаемыми дефектами, итог прогона, метрики по ролям,
// RU: pass^k и согласие опровергателя с разметкой (runbook, раздел "Scoring"). Чистые функции без доступа к файлам.

export const SEVERITIES = ['info', 'low', 'medium', 'high', 'critical'];
export const VERIFIER_ROLES = ['security', 'functional', 'edge-case'];

// EN: Lines added on each side of an expected range before the overlap test.
// RU: Строки, добавляемые с каждой стороны ожидаемого диапазона перед проверкой пересечения.
export const LINE_TOLERANCE = 3;

// EN: Lowest severity that counts as a false positive on a clean control (it needs a fix or a human disposition).
// RU: Наименьшая серьезность, считающаяся ложным срабатыванием на чистой фикстуре (требует исправления или решения человека).
export const FP_MIN_SEVERITY = 'medium';

export function severityAtLeast(severity, min) {
  return SEVERITIES.indexOf(severity) >= SEVERITIES.indexOf(min);
}

function overlaps(location, expected, tolerance) {
  const start = expected.line_start - tolerance;
  const end = (expected.line_end ?? expected.line_start) + tolerance;
  const fStart = location.line_start;
  const fEnd = location.line_end ?? location.line_start;
  return fStart <= end && fEnd >= start;
}

/**
 * EN: True when the finding is at the expected file and lines and names an accepted category (or the expected CWE).
 * RU: Истина, если находка указывает ожидаемые файл и строки и принятую категорию (или ожидаемый CWE).
 */
export function matchesDefect(finding, defect, tolerance = LINE_TOLERANCE) {
  const location = finding.location ?? {};
  if (location.file !== defect.location.file) return false;
  if (!overlaps(location, defect.location, tolerance)) return false;
  if ((defect.categories ?? []).includes(finding.category)) return true;
  return defect.cwe !== undefined && finding.rule === defect.cwe;
}

/**
 * EN: Label of one finding against the fixture: tp (matches a defect), incidental (matches a human-reviewed valid
 * EN: entry), debatable (matches a human-reviewed entry whose validity is arguable; counted neither as fp nor as tp),
 * EN: fp / noise (clean control, by severity), unlabeled (unmatched on a seeded fixture).
 * RU: Метка одной находки относительно фикстуры: tp (совпала с дефектом), incidental (совпала с проверенной человеком
 * RU: допустимой записью), debatable (совпала с проверенной записью, допустимость которой спорна; не считается ни fp,
 * RU: ни tp), fp / noise (чистая фикстура, по серьезности), unlabeled (не совпала на фикстуре с дефектом).
 */
export function labelFinding(finding, fixture) {
  for (const defect of fixture.defects) {
    if (matchesDefect(finding, defect)) return { label: 'tp', defect: defect.id };
  }
  for (const entry of fixture.incidental ?? []) {
    if (entry.label === 'valid' && matchesDefect(finding, entry)) return { label: 'incidental', defect: entry.id };
    if (entry.label === 'debatable' && matchesDefect(finding, entry)) return { label: 'debatable', defect: entry.id };
  }
  if (fixture.kind === 'clean') {
    return { label: severityAtLeast(finding.severity, FP_MIN_SEVERITY) ? 'fp' : 'noise' };
  }
  return { label: 'unlabeled' };
}

function summary(finding) {
  const l = finding.location ?? {};
  return {
    category: finding.category,
    rule: finding.rule ?? null,
    severity: finding.severity,
    confidence: finding.confidence,
    title: finding.title,
    location: `${l.file}:${l.line_start}`,
  };
}

/**
 * EN: Outcome of one run of one role on one fixture. A failed run (missing or invalid output, maxTurns, error)
 * EN: detects nothing and never passes.
 * RU: Итог одного прогона одной роли на одной фикстуре. Неудачный прогон (нет или неверный выход, maxTurns, ошибка)
 * RU: ничего не находит и не считается пройденным.
 */
export function classifyRun({ fixture, role, run }) {
  const expected = fixture.defects.filter((d) => d.roles.includes(role)).map((d) => d.id);
  const failed = run.status !== 'ok';
  const findings = failed ? [] : (run.findings ?? []);
  const detected = new Set();
  const severityInRange = {};
  const falsePositives = [];
  const unlabeled = [];
  const debatable = [];
  const labels = [];
  let tp = 0;
  let noise = 0;
  let incidental = 0;
  for (const finding of findings) {
    const result = labelFinding(finding, fixture);
    labels.push({ ...summary(finding), ...result });
    if (result.label === 'tp') {
      tp += 1;
      if (expected.includes(result.defect)) {
        detected.add(result.defect);
        const defect = fixture.defects.find((d) => d.id === result.defect);
        const inRange =
          severityAtLeast(finding.severity, defect.severity.min) && severityAtLeast(defect.severity.max, finding.severity);
        severityInRange[result.defect] = (severityInRange[result.defect] ?? false) || inRange;
      }
    } else if (result.label === 'fp') {
      falsePositives.push(summary(finding));
    } else if (result.label === 'noise') {
      noise += 1;
    } else if (result.label === 'incidental') {
      incidental += 1;
    } else if (result.label === 'debatable') {
      debatable.push(summary(finding));
    } else {
      unlabeled.push(summary(finding));
    }
  }
  const missed = expected.filter((id) => !detected.has(id));
  const relevant = fixture.kind === 'clean' || expected.length > 0;
  const passed = !failed && missed.length === 0 && falsePositives.length === 0;
  return {
    fixture: fixture.id,
    kind: fixture.kind,
    role,
    failed,
    failure: failed ? (run.failure ?? 'error') : null,
    expected,
    detected: expected.filter((id) => detected.has(id)),
    missed,
    severity_in_range: severityInRange,
    tp,
    false_positives: falsePositives,
    noise,
    incidental,
    debatable,
    unlabeled,
    labels,
    relevant,
    passed,
  };
}

const ratio = (num, den) => (den === 0 ? null : num / den);

/**
 * EN: Recall on seeded defects, precision on clean controls (runs without a false positive), finding-level precision,
 * EN: and the list of failed runs of one role.
 * RU: Полнота на внесенных дефектах, точность на чистых фикстурах (прогоны без ложных срабатываний), точность по
 * RU: находкам и список неудачных прогонов одной роли.
 */
export function roleMetrics(runs, role) {
  const mine = runs.filter((r) => r.role === role);
  const expected = mine.reduce((n, r) => n + r.expected.length, 0);
  const detected = mine.reduce((n, r) => n + r.detected.length, 0);
  const clean = mine.filter((r) => r.kind === 'clean');
  const withoutFp = clean.filter((r) => !r.failed && r.false_positives.length === 0).length;
  const tp = mine.reduce((n, r) => n + r.tp, 0);
  const fp = mine.reduce((n, r) => n + r.false_positives.length, 0);
  return {
    recall: { value: ratio(detected, expected), detected, expected },
    clean_precision: { value: ratio(withoutFp, clean.length), clean_runs: clean.length, runs_without_fp: withoutFp },
    finding_precision: { value: ratio(tp, tp + fp), tp, fp },
    noise: mine.reduce((n, r) => n + r.noise, 0),
    unlabeled: mine.reduce((n, r) => n + r.unlabeled.length, 0),
    debatable: mine.reduce((n, r) => n + (r.debatable?.length ?? 0), 0),
    runs: mine.length,
    failures: mine
      .filter((r) => r.failed)
      .map((r) => ({ fixture: r.fixture, run: r.run ?? null, failure: r.failure })),
  };
}

/**
 * EN: pass^k of one role: share of relevant fixtures (seeded with an expectation of the role, or clean) whose first
 * EN: k runs all pass. Fixtures with fewer than k runs are left out and named in `not_run`.
 * RU: pass^k одной роли: доля релевантных фикстур (с ожиданием для роли или чистых), у которых все первые k
 * RU: прогонов пройдены. Фикстуры с числом прогонов меньше k не учитываются и перечислены в `not_run`.
 */
export function passK(runs, role, k) {
  const byFixture = new Map();
  for (const run of runs.filter((r) => r.role === role && r.relevant)) {
    byFixture.set(run.fixture, [...(byFixture.get(run.fixture) ?? []), run]);
  }
  const perFixture = [];
  const notRun = [];
  for (const [fixture, items] of [...byFixture].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    if (items.length < k) {
      notRun.push(fixture);
      continue;
    }
    const ordered = [...items].sort((a, b) => (a.run ?? 0) - (b.run ?? 0)).slice(0, k);
    const flags = ordered.map((r) => r.passed);
    perFixture.push({ fixture, runs: flags, pass: flags.every(Boolean) });
  }
  const passing = perFixture.filter((f) => f.pass).length;
  return { k, fixtures: perFixture.length, passing, value: ratio(passing, perFixture.length), per_fixture: perFixture, not_run: notRun };
}

/**
 * EN: Agreement of refuter verdicts with the labels: confirm on tp, refute on fp. Unlabeled findings are counted
 * EN: separately; unverified and predates on a labeled finding are disagreements.
 * RU: Согласие вердиктов опровергателя с разметкой: confirm для tp, refute для fp. Неразмеченные находки считаются
 * RU: отдельно; unverified и predates на размеченной находке - несогласие.
 */
export function refuterAgreement(records) {
  const labeled = records.filter((r) => r.label === 'tp' || r.label === 'fp');
  const agrees = (r) => (r.label === 'tp' ? r.verdict === 'confirm' : r.verdict === 'refute');
  const agree = labeled.filter(agrees).length;
  const byVerdict = {};
  for (const r of records) byVerdict[r.verdict] = (byVerdict[r.verdict] ?? 0) + 1;
  return {
    labeled: labeled.length,
    agree,
    value: ratio(agree, labeled.length),
    unlabeled: records.length - labeled.length,
    by_verdict: byVerdict,
    disagreements: labeled.filter((r) => !agrees(r)),
    records,
  };
}
