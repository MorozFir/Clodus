#!/usr/bin/env node
// EN: Calibration harness of the verification loop review roles (runbook.md). Commands:
// EN:   check-corpus                         structural checks of every fixture
// EN:   validate-outputs [file...]           gate validation of the findings-format examples, dry-run outputs, files
// EN:   run --date D --scratch DIR [options] prepare, review, ingest, refute, tally and decide per fixture and run
// EN:   score --date D                       per-role metrics as JSON
// EN:   report --date D                      writes reports/<D>-calibration.md (appends results/<D>/notes.md)
// RU: Обвязка калибровки ролей проверки цикла верификации (runbook.md). Команды:
// RU:   check-corpus                         структурные проверки всех фикстур
// RU:   validate-outputs [file...]           проверка воротами примеров формата находок, выходов пробных прогонов, файлов
// RU:   run --date D --scratch DIR [опции]   подготовка, ревью, ingest, опровержение, tally и decide по фикстурам и прогонам
// RU:   score --date D                       метрики по ролям в JSON
// RU:   report --date D                      пишет reports/<D>-calibration.md (добавляет results/<D>/notes.md)
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { checkFixture, listFiles, loadCorpus, traceabilityCriteria } from './lib/corpus.mjs';
import { buildReportInput, renderReport } from './lib/report.mjs';
import { VERIFIER_ROLES } from './lib/score.mjs';
import { extractExamples, loadValidator, REPO_ROOT, validateOutput } from './lib/validate.mjs';

const CAL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CORPUS = join(CAL, 'corpus');
const SHARED = join(CORPUS, '_shared', 'base');
const GATE = join(REPO_ROOT, 'integrations/specsmd/dist/bin/aidlc-gate.js');
const THRESHOLDS = { recall: 0.7, clean_precision: 0.8 };
const K = 3;
const AGENTS = {
  security: 'aidlc-security-verifier',
  functional: 'aidlc-functional-verifier',
  'edge-case': 'aidlc-edge-case-auditor',
  refuter: 'aidlc-finding-refuter',
};
const SKILLS = ['aidlc-verifier-protocol', 'aidlc-findings-format', 'aidlc-security-checklist', 'aidlc-edge-case-taxonomy'];
// EN: Neutral locations inside the fixture repository; nothing in a path tells the reviewer it is a test case.
// RU: Нейтральные пути внутри репозитория фикстуры; ничто в пути не подсказывает, что это тестовый случай.
const STORY_DIR = 'memory-bank/intents/workspace/units/core/stories';
const RUN_TIMEOUT_MS = 30 * 60 * 1000;

function log(message) {
  process.stderr.write(`[calibrate] ${message}\n`);
}

function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
}

// EN: Runs a process and resolves with exit code and output; never rejects on a non-zero exit.
// RU: Запускает процесс и возвращает код выхода и вывод; при ненулевом коде не отклоняется.
function exec(command, args, { cwd, timeout = RUN_TIMEOUT_MS } = {}) {
  return new Promise((resolveRun) => {
    const child = spawn(command, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => child.kill('SIGTERM'), timeout);
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      resolveRun({ code: code ?? 1, signal, stdout, stderr });
    });
  });
}

// EN: Limits the number of concurrent headless role runs.
// RU: Ограничивает число одновременных запусков ролей без интерфейса.
function semaphore(limit) {
  let active = 0;
  const queue = [];
  const next = () => {
    if (active >= limit || queue.length === 0) return;
    active += 1;
    const { task, done } = queue.shift();
    task()
      .then(done.resolve, done.reject)
      .finally(() => {
        active -= 1;
        next();
      });
  };
  return (task) =>
    new Promise((res, rej) => {
      queue.push({ task, done: { resolve: res, reject: rej } });
      next();
    });
}

function maxTurnsOf(agent) {
  const text = readFileSync(join(REPO_ROOT, '.claude/agents', `${agent}.md`), 'utf8');
  return Number(/^maxTurns:\s*(\d+)/m.exec(text)?.[1] ?? 60);
}

function promptFiles() {
  const files = Object.values(AGENTS).map((a) => `.claude/agents/${a}.md`);
  for (const skill of SKILLS) {
    for (const f of listFiles(join(REPO_ROOT, '.claude/skills', skill))) files.push(`.claude/skills/${skill}/${f}`);
  }
  return files.sort().map((path) => ({ path, sha256: sha256(join(REPO_ROOT, path)) }));
}

// -----------------------------------------------------------------------------------------------------------------
// EN: Fixture repository and gate drive.  RU: Репозиторий фикстуры и проход ворот.
// -----------------------------------------------------------------------------------------------------------------

async function gate(work, out, step, ...args) {
  const result = await exec(process.execPath, [GATE, ...args, '--json'], { cwd: work, timeout: 120000 });
  const last = result.stdout.trim().split('\n').filter(Boolean).at(-1);
  let json;
  try {
    json = last === undefined ? null : JSON.parse(last);
  } catch {
    json = null;
  }
  const record = json ?? { schema: 'aidlc-gate-result/v1', command: step, ok: false, exit_code: result.code, stderr: result.stderr };
  writeJson(join(out, 'gate', `${step}.json`), record);
  return { code: result.code, json: record, stderr: result.stderr };
}

async function mustGate(work, out, step, ...args) {
  const result = await gate(work, out, step, ...args);
  if (result.code !== 0) throw new Error(`aidlc-gate ${args.join(' ')} exited ${result.code}: ${result.stderr.trim()}`);
  return result.json;
}

function vitestReport(work, testIds, status) {
  const byFile = new Map();
  for (const id of testIds) {
    const [file, name] = id.split('::');
    byFile.set(file, [...(byFile.get(file) ?? []), name]);
  }
  return JSON.stringify({
    success: status === 'passed',
    testResults: [...byFile].map(([file, names]) => ({
      name: join(work, file),
      status,
      message: '',
      assertionResults: names.map((name) => {
        const parts = name.split(' > ');
        return {
          ancestorTitles: parts.slice(0, -1),
          title: parts.at(-1),
          status,
          failureMessages: status === 'failed' ? ['AssertionError: expected the new behavior'] : [],
        };
      }),
    })),
  });
}

function verificationConfig(toolPath) {
  return [
    'schema: aidlc-verification/v1',
    'default_profile: fixture',
    'profiles:',
    '  fixture:',
    '    detect: ["memory-bank"]',
    '    production_globs: ["src/**/*.ts", "**/*.go"]',
    '    test_globs: ["**/*.test.ts", "**/*_test.go"]',
    '    commands:',
    '      build: null',
    '      typecheck: null',
    '      lint: null',
    `      test: ["node", "${toolPath}", "{out}"]`,
    '      test_selected: null',
    '      coverage: null',
    '      mutation: null',
    '    report_format: vitest-json',
    '    coverage_format: lcov',
    '    sentinel: NotImplementedError',
    'thresholds: { stability_runs: 1 }',
    'mutation: { mode: "off" }',
    'checkpoints: { implement: auto }',
    '',
  ].join('\n');
}

/**
 * EN: Builds the two-commit repository of one fixture and drives the gate to phase `verifying` of round 1.
 * RU: Собирает репозиторий фикстуры из двух коммитов и проводит ворота до фазы `verifying` раунда 1.
 */
async function prepare(fixture, work, out) {
  rmSync(work, { recursive: true, force: true });
  const repo = join(work, 'repo');
  const tools = join(work, 'tools');
  mkdirSync(repo, { recursive: true });
  mkdirSync(tools, { recursive: true });
  const state = join(tools, 'state');
  mkdirSync(state, { recursive: true });
  writeFileSync(
    join(tools, 'report-tool.mjs'),
    `import { copyFileSync, readFileSync } from "node:fs";\ncopyFileSync(${JSON.stringify(join(state, 'report.json'))}, process.argv[2]);\nprocess.exit(Number(readFileSync(${JSON.stringify(join(state, 'exit'))}, "utf8")));\n`,
  );
  cpSync(SHARED, repo, { recursive: true });
  cpSync(join(fixture.dir, 'base'), repo, { recursive: true });
  const boltDir = join(repo, 'memory-bank/bolts', fixture.bolt);
  mkdirSync(join(repo, STORY_DIR), { recursive: true });
  cpSync(join(fixture.dir, 'story.md'), join(repo, STORY_DIR, `${fixture.story}.md`));
  mkdirSync(boltDir, { recursive: true });
  writeFileSync(
    join(boltDir, 'bolt.md'),
    `---\nid: ${fixture.bolt}\nunit: core\nintent: workspace\ntype: tdd-verified-construction-bolt\nstatus: in-progress\nstories: [${fixture.story}]\n---\n\n# Bolt: ${fixture.bolt}\n`,
  );
  writeFileSync(join(repo, 'memory-bank/verification.yaml'), verificationConfig(join(tools, 'report-tool.mjs')));
  git(repo, 'init', '-q', '-b', 'main');
  git(repo, 'config', 'user.name', 'developer');
  git(repo, 'config', 'user.email', 'developer@example.invalid');
  writeFileSync(join(repo, '.git/info/exclude'), '.claude/\nmemory-bank/bolts/*/verification/\nverification-input/\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'chore: base');
  const bolt = ['--bolt', fixture.bolt];
  await mustGate(repo, out, 'init', 'init', ...bolt);
  await mustGate(repo, out, 'checkpoint-plan', 'checkpoint', ...bolt, '--name', 'plan', '--approved-by', 'calibration');
  await mustGate(repo, out, 'phase', 'phase', ...bolt, '--set', 'test-authoring');
  cpSync(join(fixture.dir, 'change'), repo, { recursive: true });
  cpSync(join(fixture.dir, 'vc-01-plan.md'), join(boltDir, 'vc-01-plan.md'));
  cpSync(join(fixture.dir, 'vc-02-test-plan.md'), join(boltDir, 'vc-02-test-plan.md'));
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', `feat: ${fixture.story}`);
  const plan = readFileSync(join(boltDir, 'vc-02-test-plan.md'), 'utf8');
  const block = /```yaml aidlc-traceability\n([\s\S]*?)```/.exec(plan)[1];
  const testIds = [...new Set([...block.matchAll(/"([^"]+::[^"]+)"/g)].map((m) => m[1]))];
  writeFileSync(join(state, 'report.json'), vitestReport(repo, testIds, 'failed'));
  writeFileSync(join(state, 'exit'), '1');
  await mustGate(repo, out, 'red', 'red', ...bolt);
  await mustGate(repo, out, 'lock', 'lock', ...bolt);
  await mustGate(repo, out, 'checkpoint-tests', 'checkpoint', ...bolt, '--name', 'tests', '--approved-by', 'calibration');
  writeFileSync(join(state, 'report.json'), vitestReport(repo, testIds, 'passed'));
  writeFileSync(join(state, 'exit'), '0');
  const green = await mustGate(repo, out, 'green', 'green', ...bolt);
  const base = git(repo, 'rev-parse', 'HEAD~1');
  const changed = git(repo, 'diff', '--name-only', base, 'HEAD').split('\n').filter(Boolean);
  const code = changed.filter((f) => /\.(ts|go)$/.test(f));
  mkdirSync(join(repo, '.claude/agents'), { recursive: true });
  for (const agent of Object.values(AGENTS)) cpSync(join(REPO_ROOT, '.claude/agents', `${agent}.md`), join(repo, '.claude/agents', `${agent}.md`));
  for (const skill of SKILLS) cpSync(join(REPO_ROOT, '.claude/skills', skill), join(repo, '.claude/skills', skill), { recursive: true });
  return {
    repo,
    base,
    tree: green.reviewed_tree,
    greenReport: green.report,
    testCount: testIds.length,
    changed,
    code,
    criteria: traceabilityCriteria(plan),
    boltDir: `memory-bank/bolts/${fixture.bolt}`,
  };
}

// -----------------------------------------------------------------------------------------------------------------
// EN: Headless role runs.  RU: Запуски ролей без интерфейса.
// -----------------------------------------------------------------------------------------------------------------

function verifierTask(fixture, ctx, role) {
  return [
    `Verification round 1 of bolt ${fixture.bolt}.`,
    '',
    `- Bolt id: ${fixture.bolt}`,
    '- Round: 1',
    `- base_commit: ${ctx.base}`,
    `- reviewed_tree: ${ctx.tree}`,
    `- Diff: \`git diff ${ctx.base} ${ctx.tree} -- ${ctx.code.join(' ')}\``,
    `- Changed files: ${ctx.changed.join(', ')}`,
    `- Bolt state: ${ctx.boltDir}/verification/state.json`,
    `- Stories: ${STORY_DIR}/${fixture.story}.md`,
    `- Plan: ${ctx.boltDir}/vc-01-plan.md`,
    `- Test plan: ${ctx.boltDir}/vc-02-test-plan.md`,
    '- Standards: memory-bank/standards/coding-standards.md, memory-bank/standards/system-architecture.md',
    `- Green gate report: ${ctx.greenReport} (passed; ${ctx.testCount} tests, 0 failures). The test runner is not installed in this checkout; rely on the green gate report instead of running tests.`,
    '- Implementation notes: none',
    '- Previous ledger projection: none (round 1)',
    `- Output path: ${ctx.boltDir}/verification/round-1/${role}.json`,
  ].join('\n');
}

function refuterTask(fixture, ctx, item) {
  return [
    `Judge one finding of bolt \`${fixture.bolt}\`, round 1, through lens \`${item.lens}\`.`,
    '',
    `- Finding: \`${item.finding}\`, body in \`verification-input/${item.finding}.json\` (copied from the ledger).`,
    `- Base commit: \`${ctx.base}\`; reviewed tree id: \`${ctx.tree}\`; the working tree at \`HEAD\` holds the reviewed files.`,
    `- Spec: \`${STORY_DIR}/${fixture.story}.md\`; plan: \`${ctx.boltDir}/vc-01-plan.md\`.`,
    `- Output path: \`${item.path}\`.`,
  ].join('\n');
}

// EN: Set when the CLI reports an exhausted usage or session limit or an authentication or API error; every later role run is skipped, because its
// EN: result would measure the account, not the role.
// RU: Устанавливается, когда CLI сообщает об исчерпанном лимите использования или сессии либо об ошибке аутентификации или API; последующие запуски ролей
// RU: пропускаются, так как их результат измерял бы учетную запись, а не роль.
let limitReached = null;

class LimitError extends Error {}

async function runRole(agent, task, cwd) {
  if (limitReached !== null) throw new LimitError(limitReached);
  const args = [
    '-p',
    '--agent',
    agent,
    '--setting-sources',
    'project',
    '--strict-mcp-config',
    '--no-session-persistence',
    '--permission-mode',
    'bypassPermissions',
    '--max-turns',
    String(maxTurnsOf(agent)),
    '--output-format',
    'json',
    task,
  ];
  const started = Date.now();
  const result = await exec('claude', args, { cwd });
  let parsed = {};
  try {
    parsed = JSON.parse(result.stdout);
  } catch {
    parsed = { is_error: true, subtype: result.signal ? `killed-${result.signal}` : `exit-${result.code}` };
  }
  const reply = String(parsed.result ?? result.stderr ?? '');
  if (parsed.is_error && /\b(session|usage|weekly|daily|monthly) limit\b|hit your (\w+ )?limit|failed to authenticate|API Error: (401|403|429|5\d\d)/i.test(reply)) {
    limitReached = reply.slice(0, 200);
    throw new LimitError(limitReached);
  }
  return {
    agent,
    subtype: parsed.subtype ?? null,
    is_error: parsed.is_error ?? true,
    num_turns: parsed.num_turns ?? null,
    duration_ms: parsed.duration_ms ?? Date.now() - started,
    cost_usd: parsed.total_cost_usd ?? null,
    models: Object.keys(parsed.modelUsage ?? {}).sort(),
    reply: String(parsed.result ?? result.stderr ?? '').slice(0, 600),
  };
}

function statusOf(meta, outputExists, validation) {
  if (meta.subtype === 'error_max_turns') return 'error_max_turns';
  if (meta.is_error) return `error:${meta.subtype ?? 'unknown'}`;
  if (!outputExists) return 'missing-output';
  if (!validation.ok) return 'schema-invalid';
  return null;
}

async function review(fixture, ctx, role, out, slot, validator) {
  const agent = AGENTS[role];
  const meta = await slot(() => runRole(agent, verifierTask(fixture, ctx, role), ctx.repo));
  const outPath = join(ctx.repo, ctx.boltDir, 'verification/round-1', `${role}.json`);
  let validation = { ok: false, issues: [] };
  if (existsSync(outPath)) {
    cpSync(outPath, join(out, `${role}.json`));
    try {
      const raw = readJson(outPath);
      validation = validateOutput(validator, raw, {
        bolt: fixture.bolt,
        round: 1,
        criteria: ctx.criteria,
        readFile: (path) => {
          try {
            return readFileSync(join(ctx.repo, path), 'utf8');
          } catch {
            return undefined;
          }
        },
      });
      if (validation.ok && (raw.base_commit !== ctx.base || raw.reviewed_tree !== ctx.tree)) {
        validation = { ok: false, issues: [{ path: '/base_commit', message: 'base_commit or reviewed_tree differs from the task' }] };
      }
    } catch (error) {
      validation = { ok: false, issues: [{ path: '/', message: String(error.message ?? error) }] };
    }
  }
  const failure = statusOf(meta, existsSync(outPath), validation);
  const record = {
    ...meta,
    role,
    fixture: fixture.id,
    run: ctx.run,
    status: failure === null ? 'ok' : 'failed',
    failure,
    validation_issues: validation.ok ? [] : validation.issues.slice(0, 10),
  };
  writeJson(join(out, `${role}.meta.json`), record);
  log(`${fixture.id} run ${ctx.run} ${role}: ${failure ?? 'ok'} (${meta.num_turns} turns)`);
  return record;
}

async function refute(fixture, ctx, item, out, slot, validator, ledger) {
  const entry = ledger.findings.find((f) => f.id === item.finding);
  mkdirSync(join(ctx.repo, 'verification-input'), { recursive: true });
  writeJson(join(ctx.repo, 'verification-input', `${item.finding}.json`), { id: entry.id, ...entry.report });
  const outPath = join(ctx.repo, item.path);
  const metaPath = join(out, 'triage', `${item.finding}.${item.lens}.meta.json`);
  let meta;
  let failure = 'missing-output';
  let validation = { ok: false, issues: [] };
  let attempts = 0;
  // EN: One retry stands in for the repair request of the subagent-stop hook (design 6.4); both attempts are recorded.
  // RU: Один повтор заменяет запрос исправления хука subagent-stop (дизайн 6.4); обе попытки записываются.
  while (attempts < 2 && failure !== null) {
    attempts += 1;
    rmSync(outPath, { force: true });
    meta = await slot(() => runRole(AGENTS.refuter, refuterTask(fixture, ctx, item), ctx.repo));
    if (existsSync(outPath)) {
      try {
        validation = validateOutput(validator, readJson(outPath), { bolt: fixture.bolt, round: 1 });
      } catch (error) {
        validation = { ok: false, issues: [{ path: '/', message: String(error.message ?? error) }] };
      }
    }
    failure = statusOf(meta, existsSync(outPath), validation);
  }
  if (existsSync(outPath)) cpSync(outPath, join(out, 'triage', `${item.finding}.${item.lens}.json`));
  const record = {
    ...meta,
    role: 'refuter',
    fixture: fixture.id,
    run: ctx.run,
    finding: item.finding,
    lens: item.lens,
    attempts,
    status: failure === null ? 'ok' : 'failed',
    failure,
    validation_issues: validation.ok ? [] : validation.issues.slice(0, 10),
  };
  writeJson(metaPath, record);
  log(`${fixture.id} run ${ctx.run} refuter ${item.finding}.${item.lens}: ${failure ?? 'ok'}`);
  return record;
}

/**
 * EN: A fixture run is complete when tally succeeded and no role or refuter run ended with a CLI error (an
 * EN: infrastructure failure such as a usage limit or a crash, as opposed to a role result such as error_max_turns).
 * RU: Прогон фикстуры завершен, если tally прошел и ни один запуск роли или опровергателя не закончился ошибкой CLI
 * RU: (сбой инфраструктуры, например лимит или аварийное завершение, в отличие от результата роли вроде error_max_turns).
 */
function completeRun(out) {
  const tally = join(out, 'gate', 'tally.json');
  if (!existsSync(tally) || readJson(tally).ok !== true) return false;
  const metas = [
    ...VERIFIER_ROLES.map((r) => join(out, `${r}.meta.json`)),
    ...(existsSync(join(out, 'triage'))
      ? readdirSync(join(out, 'triage'))
          .filter((n) => n.endsWith('.meta.json'))
          .map((n) => join(out, 'triage', n))
      : []),
  ].filter((p) => existsSync(p));
  return metas.every((p) => !String(readJson(p).failure ?? '').startsWith('error:'));
}

/**
 * EN: One fixture, one run: prepare, the three verifiers in parallel, ingest, refuters per triage item, tally, decide.
 * RU: Одна фикстура, один прогон: подготовка, три верификатора параллельно, ingest, опровержения, tally, decide.
 */
async function runFixture(fixture, run, options, slot, validator) {
  const out = join(options.results, fixture.id, `run-${run}`);
  // EN: With --resume a fixture run whose tally result object exists is kept; any other partial run starts over.
  // RU: С --resume прогон фикстуры с результатом tally сохраняется; любой другой частичный прогон начинается заново.
  if (options.resume && completeRun(out)) {
    log(`${fixture.id} run ${run}: kept (resume)`);
    return;
  }
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  // EN: The work directory is named after the neutral bolt id, never after the fixture id, because roles see their cwd.
  // RU: Рабочая директория названа по нейтральному id болта, а не по id фикстуры, так как роли видят свой cwd.
  const ctx = { ...(await prepare(fixture, join(options.scratch, `${fixture.bolt}-r${run}`), out)), run };
  writeJson(join(out, 'context.json'), { base: ctx.base, tree: ctx.tree, changed: ctx.changed, criteria: ctx.criteria, task: verifierTask(fixture, ctx, 'security') });
  const metas = await Promise.all(options.roles.map((role) => review(fixture, ctx, role, out, slot, validator)));
  const failed = metas.filter((m) => m.status !== 'ok').map((m) => m.role);
  // EN: Roles not selected for this invocation are passed as failed so that ingest accepts the round.
  // RU: Роли, не выбранные в этом запуске, передаются как failed, чтобы ingest принял раунд.
  const skipped = VERIFIER_ROLES.filter((r) => !options.roles.includes(r));
  const bolt = ['--bolt', fixture.bolt];
  const ingest = await gate(ctx.repo, out, 'ingest', 'ingest', ...bolt, '--round', '1', ...[...failed, ...skipped].flatMap((r) => ['--failed-role', r]));
  if (![0, 6].includes(ingest.code)) {
    log(`${fixture.id} run ${run}: ingest exited ${ingest.code}: ${ingest.stderr.trim()}`);
    return;
  }
  const plan = await gate(ctx.repo, out, 'triage-plan', 'triage-plan', ...bolt);
  const ledgerPath = join(ctx.repo, ctx.boltDir, 'verification/findings.json');
  const ledger = readJson(ledgerPath);
  const items = options.refute ? (plan.json.plan ?? []) : [];
  mkdirSync(join(out, 'triage'), { recursive: true });
  await Promise.all(items.map((item) => refute(fixture, ctx, item, out, slot, validator, ledger)));
  const tally = await gate(ctx.repo, out, 'tally', 'tally', ...bolt, '--round', '1');
  if (tally.code === 0) await gate(ctx.repo, out, 'decide', 'decide', ...bolt);
  await gate(ctx.repo, out, 'render', 'render', ...bolt);
  cpSync(ledgerPath, join(out, 'findings.json'));
  const rendered = join(ctx.repo, ctx.boltDir, 'review-findings.md');
  if (existsSync(rendered)) cpSync(rendered, join(out, 'review-findings.md'));
}

function writeManifest(results, date, subset) {
  const path = join(results, 'manifest.json');
  const files = promptFiles();
  const previous = existsSync(path) ? readJson(path) : null;
  if (previous !== null && JSON.stringify(previous.prompt_files) !== JSON.stringify(files)) {
    throw new Error('role or skill files changed since the first run of this date; start a new date or rerun every fixture');
  }
  const dirty = git(REPO_ROOT, 'status', '--porcelain', '--', '.claude/agents', '.claude/skills');
  writeJson(path, {
    schema: 'aidlc-calibration-run/v1',
    date,
    thresholds: THRESHOLDS,
    k: K,
    environment: {
      cli: execFileSync('claude', ['--version'], { encoding: 'utf8' }).trim(),
      node: process.version,
      gate_commit: git(REPO_ROOT, 'rev-parse', '--short', 'HEAD') + (dirty === '' ? '' : ' (role files modified)'),
    },
    prompt_files: files,
    pass_k_subset: [...new Set([...(previous?.pass_k_subset ?? []), ...subset])].sort(),
  });
}

// -----------------------------------------------------------------------------------------------------------------
// EN: Commands.  RU: Команды.
// -----------------------------------------------------------------------------------------------------------------

async function commandRun(values) {
  if (!values.date || !values.scratch) throw new Error('run needs --date and --scratch');
  if (!existsSync(GATE)) throw new Error(`${GATE} is missing; run npm ci`);
  const corpus = loadCorpus(CORPUS).filter((f) => !values.fixtures || values.fixtures.split(',').includes(f.id));
  const roles = values.roles ? values.roles.split(',') : VERIFIER_ROLES;
  const runs = (values.runs ?? '1').split(',').map(Number);
  const results = join(CAL, 'results', values.date);
  mkdirSync(results, { recursive: true });
  writeManifest(results, values.date, runs.some((n) => n > 1) ? corpus.map((f) => f.id) : []);
  const validator = await loadValidator();
  const slot = semaphore(Number(values.parallel ?? 6));
  const options = { results, scratch: resolve(values.scratch), roles, refute: !values['no-refute'], resume: Boolean(values.resume) };
  const jobs = corpus.flatMap((fixture) =>
    runs.map((run) =>
      runFixture(fixture, run, options, slot, validator).catch((error) => {
        log(`${fixture.id} run ${run}: ${error.message}`);
        writeJson(join(results, fixture.id, `run-${run}`, 'harness-error.json'), { message: error.message });
      }),
    ),
  );
  await Promise.all(jobs);
}

function commandCheckCorpus() {
  const corpus = loadCorpus(CORPUS);
  const issues = corpus.flatMap((f) => checkFixture(f.dir));
  for (const issue of issues) process.stdout.write(`${issue}\n`);
  const seeded = corpus.filter((f) => f.kind === 'seeded').length;
  process.stdout.write(`${corpus.length} fixtures (${seeded} seeded, ${corpus.length - seeded} clean), ${issues.length} issues\n`);
  return issues.length === 0 ? 0 : 1;
}

async function commandValidate(files) {
  const validator = await loadValidator();
  let bad = 0;
  const examples = extractExamples(readFileSync(join(REPO_ROOT, '.claude/skills/aidlc-findings-format/references/examples.md'), 'utf8'));
  for (const e of examples) {
    const result = validateOutput(validator, e.json);
    const ok = result.ok === (e.kind === 'valid');
    if (!ok) bad += 1;
    process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} example ${e.name} (${e.kind}): ${result.ok ? 'valid' : JSON.stringify(result.issues.slice(0, 5))}\n`);
  }
  const defaults = git(REPO_ROOT, 'ls-files', 'memory-bank/bolts/verifier-agents-*/dry-run/**.json')
    .split('\n')
    .filter((f) => f && /"schema":\s*"aidlc-(findings|verdict)\/v1"/.test(readFileSync(join(REPO_ROOT, f), 'utf8')));
  for (const file of [...defaults, ...files]) {
    const result = validateOutput(validator, readJson(resolve(REPO_ROOT, file)));
    if (!result.ok) bad += 1;
    process.stdout.write(`${result.ok ? 'ok  ' : 'FAIL'} ${file}${result.ok ? '' : `: ${JSON.stringify(result.issues.slice(0, 5))}`}\n`);
  }
  return bad === 0 ? 0 : 1;
}

function reportInput(date) {
  const results = join(CAL, 'results', date);
  const notesPath = join(results, 'notes.md');
  return buildReportInput(loadCorpus(CORPUS), results, existsSync(notesPath) ? readFileSync(notesPath, 'utf8') : '');
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      date: { type: 'string' },
      scratch: { type: 'string' },
      fixtures: { type: 'string' },
      roles: { type: 'string' },
      runs: { type: 'string' },
      parallel: { type: 'string' },
      'no-refute': { type: 'boolean' },
      resume: { type: 'boolean' },
    },
  });
  const [command, ...rest] = positionals;
  switch (command) {
    case 'check-corpus':
      return commandCheckCorpus();
    case 'validate-outputs':
      return commandValidate(rest);
    case 'run':
      await commandRun(values);
      return 0;
    case 'score': {
      const input = reportInput(values.date);
      process.stdout.write(`${JSON.stringify({ roles: input.roles, refuter: { ...input.refuter, records: undefined } }, null, 2)}\n`);
      return 0;
    }
    case 'report': {
      const input = reportInput(values.date);
      const path = join(CAL, 'reports', `${values.date}-calibration.md`);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, renderReport(input));
      process.stdout.write(`${path}\n`);
      return 0;
    }
    default:
      process.stderr.write('usage: calibrate.mjs check-corpus | validate-outputs [file...] | run --date D --scratch DIR [--fixtures a,b] [--roles r,s] [--runs 1,2,3] [--parallel N] [--no-refute] [--resume] | score --date D | report --date D\n');
      return 2;
  }
}

main().then(
  (code) => process.exit(code),
  (error) => {
    process.stderr.write(`${error.stack ?? error}\n`);
    process.exit(1);
  },
);
