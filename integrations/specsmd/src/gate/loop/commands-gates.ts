// EN: Handlers of red, lock and green: the test gates of the test-gates library wired to the loop state (design 4.5, 4.6, 4.14).
// RU: Обработчики red, lock и green: тестовые ворота из библиотеки test-gates, связанные с состоянием цикла (дизайн 4.5, 4.6, 4.14).
import { access, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { CommandContext, CommandOutcome } from "../../shared/cli.js";
import { UsageError } from "../../shared/errors.js";
import { exec } from "../../shared/exec.js";
import { GATE_EXIT } from "../../shared/exit-codes.js";
import { loadOrCreateLedger, writeLedger } from "../ledger/ledger-file.js";
import {
  appendHistory,
  cloneLedger,
  lastRound,
  linkTests,
  markNotReproduced,
  refreshLoadBearing,
  requireFinding,
} from "../ledger/ledger.js";
import type { Ledger } from "../ledger/types.js";
import { validateGateReport } from "../tests/gate-report.js";
import {
  createLock,
  createUpstreamLock,
  LockInvalidError,
  namesSourceOf,
  readLock,
  writeLock,
} from "../tests/lock.js";
import { runGreenGate } from "../tests/green.js";
import { runRedGate } from "../tests/red.js";
import { resolveCommandTimeout } from "../tests/command-timeout.js";
import type { GateOutcome, GateReport, TestLock } from "../tests/types.js";
import { readExtensionStall } from "./advance.js";
import {
  fixPassSelection,
  inFixPass,
  recheckFixPass,
} from "./commands-fix-pass.js";
import {
  consumeAmendments,
  pendingAmendment,
  readConflicts,
  writeConflicts,
} from "./conflicts.js";
import { workSets } from "./decide.js";
import {
  authorizeGateDecision,
  ConditionError,
  decisionRequest,
  escalated,
  highestNumbered,
  loadState,
  locked,
  nonBlank,
  nowOf,
  openContext,
  readRecommendation,
  repoPath,
  recordGateDecision,
  reply,
  requirePhase,
  saveState,
  type Clock,
  type DecisionRequest,
  type GateContext,
} from "./context.js";
import { logEvent, moveTo, StateInvalidError } from "./state.js";
import type { GateRef, LoopState } from "./types.js";

function refOf(ctx: GateContext, outcome: GateOutcome): GateRef {
  const { report } = outcome;
  return {
    round: report.round,
    attempt: report.attempt,
    ok: report.ok,
    exit_code: report.exit_code,
    path: repoPath(ctx, outcome.reportPath),
    reviewed_tree: report.reviewed_tree,
    created: report.created,
  };
}

// EN: Counts a failed attempt; reaching the limit hands the loop to a human (exit 6).
// RU: Учитывает неудачную попытку; достижение предела передает цикл человеку (код 6).
function failAttempt(
  state: LoopState,
  key: string,
  limit: number,
  now: string,
  gate: "red" | "green",
  reportNumber: number,
): { state: LoopState; escalated: boolean } {
  const attempts = (state.attempts[key] ?? 0) + 1;
  const counted: LoopState = {
    ...state,
    attempts: { ...state.attempts, [key]: attempts },
  };
  if (attempts < limit) {
    return { state: counted, escalated: false };
  }
  return {
    state: escalated(counted, now, {
      kind: "attempts",
      reasons: [`${gate}-attempts-exhausted`],
      summary: `${gate} gate failed on attempt ${String(reportNumber)} (attempt budget ${String(attempts)} of ${String(limit)} used)`,
      counter: key,
    }),
    escalated: true,
  };
}

interface FindingLinks {
  ledger: Ledger;
  linked: string[];
  confirmed: string[];
  notReproduced: string[];
  problems: string[];
}

// EN: Applies the result of the red gate in findings mode to the ledger (design 4.7 step 7, coordinator note 1).
// RU: Применяет результат красных ворот в режиме замечаний к журналу (дизайн 4.7, шаг 7, замечание координатора 1).
// EN: `fixPass` is the selection of the fix pass of the single review round, or `null` outside it: in a fix pass only the
// EN: selected findings need a repro test, and a repro test of any other finding is a problem.
// RU: `fixPass` - выборка прохода исправлений единственного раунда проверки либо `null` вне его: в проходе repro-тест
// RU: нужен только выбранным замечаниям, а repro-тест любого другого замечания является проблемой.
function applyFindingTests(
  ledger: Ledger,
  report: GateReport,
  now: string,
  selected: readonly string[] = [],
  fixPass: readonly string[] | null = null,
): FindingLinks {
  const result: FindingLinks = {
    ledger,
    linked: [],
    confirmed: [],
    notReproduced: [],
    problems: [],
  };
  const classifications = report.classifications ?? [];
  const ids = [
    ...new Set(
      classifications
        .map((item) => item.finding)
        .filter((id): id is string => id !== null),
    ),
  ].sort();
  // EN: The stored selection for the fix round widens the required-repro set, as in the decision step.
  // RU: Сохраненная выборка раунда исправлений расширяет набор "требует repro", как на шаге решения.
  const sets = workSets(ledger, selected);
  const required =
    fixPass ??
    [...sets.loadBearing, ...sets.reproRequired].map((finding) => finding.id);
  for (const id of required) {
    if (!ids.includes(id)) {
      result.problems.push(
        `finding ${id} has no repro test of this lock epoch in the traceability block`,
      );
    }
  }
  for (const id of ids) {
    const found = ledger.findings.find((finding) => finding.id === id);
    if (found?.status !== "OPEN") {
      result.problems.push(
        `finding ${id} is not an OPEN finding of the ledger`,
      );
    } else if (fixPass !== null && !fixPass.includes(id)) {
      result.problems.push(
        `finding ${id} is not selected for the fix pass (aidlc-gate fix-pass selected ${fixPass.join(", ")})`,
      );
    }
  }
  if (result.problems.length > 0) {
    return result;
  }
  let next = ledger;
  for (const id of ids) {
    const own = classifications.filter((item) => item.finding === id);
    if (own.every((item) => item.class === "passed")) {
      next = markNotReproduced(next, { findings: [id], now });
      result.notReproduced.push(id);
      continue;
    }
    next = linkTests(next, {
      finding: id,
      tests: own.filter((item) => item.accepted).map((item) => item.test),
      now,
    });
    result.linked.push(id);
    if (requireFinding(next, id).verification.status === "unverified") {
      // EN: The ledger library does not confirm findings; a failing repro test is the verdict for `unverified` ones.
      // RU: Библиотека журнала не подтверждает замечания; для `unverified` вердиктом служит падающий repro-тест.
      next = cloneLedger(next);
      const finding = requireFinding(next, id);
      finding.verification.status = "confirmed";
      appendHistory(
        finding,
        now,
        lastRound(next),
        "voted",
        "confirmed by a failing repro test",
      );
      refreshLoadBearing(next);
      result.confirmed.push(id);
    }
  }
  result.ledger = next;
  return result;
}

/**
 * EN: Command timeout for this gate run (environment, bolt, project, default; never snapshotted).
 * RU: Таймаут команд для этого запуска ворот (окружение, болт, проект, по умолчанию; не входит в снимок).
 */
async function commandTimeout(
  ctx: Awaited<ReturnType<typeof openContext>>,
  cmd: CommandContext,
): Promise<number> {
  return resolveCommandTimeout({
    root: ctx.root,
    boltFile: ctx.paths.boltFile,
    env: cmd.env,
  });
}

export async function runRed(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  const findings = cmd.getFlag("findings");
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    requirePhase(
      state,
      findings ? ["extending-tests"] : ["test-authoring"],
      findings ? "red --findings" : "red",
    );
    if (findings) {
      // EN: A stalled extension has no finding to reproduce: the gate is not run, no attempt is counted, and the
      // EN: reply names the advance command.
      // RU: У остановившегося расширения нет замечания для воспроизведения: ворота не запускаются, попытка не
      // RU: учитывается, а ответ называет команду продвижения.
      const stall = await readExtensionStall(ctx.paths, state);
      if (stall !== null) {
        return reply(ctx, state, "red", {
          exitCode: GATE_EXIT.USAGE,
          next: stall.command,
          result: { gate: "red", run: false, advanceable: stall },
          lines: [`red --findings not run: ${stall.reason}`],
        });
      }
    }
    const round = state.round;
    const key = `red-${String(round)}`;
    // EN: The report number follows the files on disk, so a counter reset never reuses a number.
    // RU: Номер отчета следует за файлами на диске, поэтому сброс счетчика не переиспользует номер.
    const attempt =
      Math.max(
        state.attempts[key] ?? 0,
        await highestNumbered(
          ctx.paths.gatesDir,
          `${key}-`,
          repoPath(ctx, ctx.paths.gatesDir),
        ),
      ) + 1;
    const timeoutMs = await commandTimeout(ctx, cmd);
    const outcome = await runRedGate({
      cwd: ctx.root,
      timeoutMs,
      bolt: ctx.bolt,
      round,
      attempt,
      config: state.config,
      testPlanPath: repoPath(ctx, ctx.paths.testPlanPath),
      gatesDir: repoPath(ctx, ctx.paths.gatesDir),
      ...(findings
        ? { findings: true, epoch: state.lock_epoch + 1 }
        : {
            criteriaPlanPath: repoPath(
              ctx,
              join(ctx.paths.boltDir, "vc-01-plan.md"),
            ),
          }),
      now: ctx.clock,
    });
    const now = nowOf(ctx);
    const ref = refOf(ctx, outcome);
    const artifacts = [repoPath(ctx, outcome.reportPath)];
    const details = {
      gate: "red",
      attempt,
      exit_code: outcome.exitCode,
      report: ref.path,
      failing_tests: outcome.report.failing_tests ?? [],
      problems: outcome.report.problems ?? [],
    };
    let links: FindingLinks | null = null;
    let problems: string[] = [...(outcome.report.problems ?? [])];
    let ok = outcome.exitCode === GATE_EXIT.PASS;
    if (ok && findings) {
      const ledger = await loadOrCreateLedger(ctx.paths.ledgerPath, ctx.bolt);
      links = applyFindingTests(
        ledger,
        outcome.report,
        now,
        (state.selected_for_fix ?? []).flatMap((item) => item.findings),
        inFixPass(state) ? fixPassSelection(state) : null,
      );
      if (links.problems.length > 0) {
        ok = false;
        problems = [...problems, ...links.problems];
      }
    }
    if (!ok) {
      const failed = failAttempt(
        { ...state, last_red: ref },
        key,
        state.config.loop.max_red_attempts,
        now,
        "red",
        attempt,
      );
      await saveState(ctx, failed.state);
      return reply(ctx, failed.state, "red", {
        exitCode: failed.escalated ? GATE_EXIT.ESCALATE : GATE_EXIT.FAIL,
        artifacts: [...artifacts, repoPath(ctx, ctx.paths.statePath)],
        result: { ...details, problems, escalated: failed.escalated },
        lines: [
          `red gate failed (attempt ${String(attempt)}): ${[...details.failing_tests, ...problems].join("; ")}`,
        ],
      });
    }
    let next: LoopState = {
      ...state,
      last_red: ref,
      last_red_pass: ref,
      lock_pending: true,
    };
    if (links !== null) {
      await writeLedger(ctx.paths.ledgerPath, links.ledger);
      artifacts.push(repoPath(ctx, ctx.paths.ledgerPath));
      next = logEvent(
        next,
        now,
        "red-findings",
        `linked ${links.linked.join(", ")}; not reproduced ${links.notReproduced.join(", ")}`,
      );
    } else {
      next = moveTo(next, "locking", now, "red");
    }
    await saveState(ctx, next);
    return reply(ctx, next, "red", {
      artifacts: [...artifacts, repoPath(ctx, ctx.paths.statePath)],
      result: {
        ...details,
        ...(links === null
          ? {}
          : {
              linked: links.linked,
              confirmed: links.confirmed,
              not_reproduced: links.notReproduced,
            }),
      },
    });
  });
}

async function readRedReport(
  ctx: GateContext,
  ref: GateRef,
): Promise<GateReport> {
  let value: unknown;
  try {
    value = JSON.parse(await readFile(`${ctx.root}/${ref.path}`, "utf8"));
  } catch (cause) {
    throw new StateInvalidError(`red gate report ${ref.path} cannot be read`, {
      cause,
    });
  }
  const issues = validateGateReport(value);
  if (issues.length > 0) {
    throw new StateInvalidError(
      `red gate report ${ref.path} is invalid: ${issues.slice(0, 3).join("; ")}`,
    );
  }
  return value as GateReport;
}

/**
 * EN: Resolves a ref to a full commit id; a ref that starts with a dash or names no commit is a usage error.
 * RU: Разрешает ссылку в полный идентификатор коммита; ссылка с дефисом в начале или без коммита - ошибка использования.
 */
async function resolveCommit(
  root: string,
  ref: string,
  timeoutMs: number,
): Promise<string> {
  if (ref.startsWith("-") || ref.trim() === "") {
    throw new UsageError(`invalid ref ${ref}: a ref must not start with "-"`);
  }
  const result = await exec(
    [
      "git",
      "-c",
      "core.warnAmbiguousRefs=true",
      "rev-parse",
      "--verify",
      `${ref}^{commit}`,
    ],
    {
      cwd: root,
      timeoutMs,
      env: { GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0", LC_ALL: "C" },
    },
  );
  const commit = result.stdout.trim();
  if (result.status !== 0 || commit === "") {
    throw new UsageError(`unknown ref ${ref}: it does not name a commit`);
  }
  // EN: git warns on stderr when several refs match the name; the choice would depend on the ref order.
  // RU: git предупреждает в stderr, когда имени соответствует несколько ссылок; выбор зависел бы от порядка ссылок.
  if (/is ambiguous/.test(result.stderr)) {
    throw new UsageError(
      `ambiguous ref ${ref}: it matches more than one ref, give a full ref name or a commit id`,
    );
  }
  return commit;
}

async function runUpstreamLock(
  cmd: CommandContext,
  clock: Clock,
  input: { ref: string; approvedBy: string; request: DecisionRequest },
): Promise<CommandOutcome> {
  const { ref, approvedBy, request } = input;
  const ctx = await openContext(cmd, clock);
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    requirePhase(state, ["awaiting-human", "implementing"], "lock --upstream");
    const decision = await authorizeGateDecision(ctx, request);
    const timeoutMs = await commandTimeout(ctx, cmd);
    const commit = await resolveCommit(ctx.root, ref, timeoutMs);
    const hasFile = await access(ctx.paths.lockPath).then(
      () => true,
      () => false,
    );
    if (state.lock_epoch === 0 || !hasFile) {
      throw new ConditionError(
        "no test lock to re-lock: the tests have not been locked yet",
      );
    }
    const previous = await readLock(ctx.paths.lockPath);
    const warnings: string[] = [];
    const lock = await createUpstreamLock({
      cwd: ctx.root,
      bolt: ctx.bolt,
      config: state.config,
      previous,
      ref,
      commit,
      approvedBy,
      baseCommit: state.base_commit,
      now: ctx.clock,
      timeoutMs,
      onWarning: (message) => warnings.push(message),
    });
    const entry = lock.amendments[lock.amendments.length - 1];
    const files = entry?.files ?? [];
    const now = nowOf(ctx);
    // EN: The epoch is not a phase transition: the event is logged and `updated` keeps its value.
    // RU: Эпоха не является сменой фазы: событие записывается, а `updated` сохраняет прежнее значение.
    const next: LoopState = {
      ...logEvent(
        { ...state, lock_epoch: lock.epoch },
        now,
        "lock",
        `upstream epoch ${String(lock.epoch)} from ${ref}, ${String(files.length)} file(s)`,
        decision.fields,
      ),
      updated: state.updated,
    };
    await recordGateDecision(ctx, decision, { approver: approvedBy, at: now });
    await writeLock(ctx.paths.lockPath, lock);
    await saveState(ctx, next);
    return reply(ctx, next, "lock", {
      artifacts: [
        repoPath(ctx, ctx.paths.lockPath),
        repoPath(ctx, ctx.paths.statePath),
      ],
      result: {
        epoch: lock.epoch,
        kind: "upstream",
        ref,
        commit,
        files,
        warnings,
      },
      lines: [
        `lock epoch ${String(lock.epoch)} (upstream ${ref}), ${String(files.length)} test file(s) re-locked`,
        ...warnings.map((message) => `warning: ${message}`),
      ],
    });
  });
}

export async function runLock(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const upstream = cmd.getString("upstream");
  readRecommendation(cmd, upstream === undefined ? "lock" : "lock --upstream");
  const approver = cmd.getString("approved-by");
  if (upstream !== undefined || approver !== undefined) {
    if (upstream === undefined || approver === undefined) {
      throw new UsageError(
        "--upstream and --approved-by are used together: lock --upstream <ref> --approved-by <name>",
      );
    }
    const approvedBy = nonBlank(approver, "--approved-by");
    const request = decisionRequest(cmd, "lock --upstream", []);
    return runUpstreamLock(cmd, clock, { ref: upstream, approvedBy, request });
  }
  const decisionOption = ["decided-by", "declared-kind", "question"].find(
    (name) => cmd.getString(name) !== undefined,
  );
  if (decisionOption !== undefined) {
    throw new UsageError(
      `--${decisionOption} is valid only with lock --upstream <ref> --approved-by <name>`,
    );
  }
  const ctx = await openContext(cmd, clock);
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    requirePhase(
      state,
      ["test-authoring", "locking", "extending-tests"],
      "lock",
    );
    const conflicts = await readConflicts(ctx.paths.conflictsPath, ctx.bolt);
    const amendment =
      state.phase === "extending-tests" ? pendingAmendment(conflicts) : null;
    if (state.phase === "locking" && !state.lock_pending) {
      throw new UsageError(
        "the tests are already locked; record CP-B with aidlc-gate checkpoint --name tests",
      );
    }
    if (
      state.last_red_pass === null ||
      (!state.lock_pending && amendment === null)
    ) {
      throw new ConditionError(
        state.phase === "extending-tests"
          ? "nothing to lock: run aidlc-gate red --findings, or resolve a conflict as test-wrong"
          : "the red gate has not passed; run aidlc-gate red first",
      );
    }
    const redReport = await readRedReport(ctx, state.last_red_pass);
    const extension = state.phase === "extending-tests";
    let previous;
    if (extension) {
      previous = await readLock(ctx.paths.lockPath);
    }
    const warnings: string[] = [];
    const lock = await createLock({
      cwd: ctx.root,
      bolt: ctx.bolt,
      config: state.config,
      redReport,
      ...(previous === undefined ? {} : { previous }),
      ...(amendment === null ? {} : { amendment }),
      now: ctx.clock,
      timeoutMs: await commandTimeout(ctx, cmd),
      onWarning: (message) => warnings.push(message),
    });
    await writeLock(ctx.paths.lockPath, lock);
    const namesSources = { runner: 0, scan: 0 };
    for (const file of Object.values(lock.files)) {
      namesSources[namesSourceOf(file)] += 1;
    }
    const now = nowOf(ctx);
    const artifacts = [repoPath(ctx, ctx.paths.lockPath)];
    let next: LoopState = {
      ...state,
      lock_pending: false,
      lock_epoch: lock.epoch,
    };
    if (amendment !== null) {
      await writeConflicts(
        ctx.paths.conflictsPath,
        consumeAmendments(conflicts),
      );
      artifacts.push(repoPath(ctx, ctx.paths.conflictsPath));
    }
    next = extension
      ? moveTo(next, "implementing", now, "lock", `epoch ${String(lock.epoch)}`)
      : logEvent(next, now, "lock", `epoch ${String(lock.epoch)}`);
    await saveState(ctx, next);
    return reply(ctx, next, "lock", {
      artifacts: [...artifacts, repoPath(ctx, ctx.paths.statePath)],
      result: {
        epoch: lock.epoch,
        files: Object.keys(lock.files).length,
        amendment: amendment !== null,
        warnings,
        names_sources: namesSources,
      },
      lines: [
        `lock epoch ${String(lock.epoch)}, ${String(Object.keys(lock.files).length)} test file(s)`,
        ...warnings.map((message) => `warning: ${message}`),
      ],
    });
  });
}

/**
 * EN: A passing green gate of the fix pass: no new review round. The selected findings are re-checked by their repro
 * EN: tests (`recheckFixPass`), the ledger is written, and the bolt returns to `reporting` in the same round.
 * RU: Пройденные зеленые ворота прохода исправлений: нового раунда проверки нет. Выбранные замечания перепроверяются
 * RU: своими repro-тестами (`recheckFixPass`), журнал записывается, и болт возвращается в `reporting` в том же раунде.
 */
async function finishFixPass(
  ctx: GateContext,
  state: LoopState,
  input: {
    ref: GateRef;
    lock: TestLock;
    artifacts: string[];
    details: Record<string, unknown>;
    now: string;
  },
): Promise<CommandOutcome> {
  const ledger = await loadOrCreateLedger(ctx.paths.ledgerPath, ctx.bolt);
  const checked = recheckFixPass(ledger, {
    selected: fixPassSelection(state),
    lock: input.lock,
    round: state.round,
    now: input.now,
  });
  await writeLedger(ctx.paths.ledgerPath, checked.ledger);
  const next = moveTo(
    { ...state, last_green: input.ref },
    "reporting",
    input.now,
    "green",
    `fix pass re-check in round ${String(state.round)}: fixed ${checked.fixed.join(", ") || "none"}; not fixed ${checked.notFixed.join(", ") || "none"}`,
  );
  await saveState(ctx, next);
  return reply(ctx, next, "green", {
    artifacts: [repoPath(ctx, ctx.paths.ledgerPath), ...input.artifacts],
    result: {
      ...input.details,
      reviewed_tree: input.ref.reviewed_tree,
      fix_pass: { fixed: checked.fixed, not_fixed: checked.notFixed },
    },
    lines: [
      `green gate passed in the fix pass; fixed ${checked.fixed.join(", ") || "none"}, not fixed ${checked.notFixed.join(", ") || "none"}; the bolt returns to reporting`,
    ],
  });
}

export async function runGreen(
  cmd: CommandContext,
  clock: Clock,
): Promise<CommandOutcome> {
  const ctx = await openContext(cmd, clock);
  return locked(ctx, async () => {
    const state = await loadState(ctx);
    requirePhase(state, ["implementing"], "green");
    const now0 = nowOf(ctx);
    let lock;
    try {
      lock = await readLock(ctx.paths.lockPath);
    } catch (error) {
      if (error instanceof LockInvalidError) {
        const tampered = escalated(state, now0, {
          kind: "tamper",
          reasons: ["tamper"],
          summary: error.message,
        });
        await saveState(ctx, tampered);
        return reply(ctx, tampered, "green", {
          exitCode: GATE_EXIT.TAMPER,
          artifacts: [repoPath(ctx, ctx.paths.statePath)],
          result: {
            gate: "green",
            exit_code: GATE_EXIT.TAMPER,
            problems: [error.message],
          },
          lines: [error.message],
        });
      }
      throw error;
    }
    const round = state.round;
    const key = `green-${String(round)}`;
    // EN: The report number follows the files on disk, so a counter reset never reuses a number.
    // RU: Номер отчета следует за файлами на диске, поэтому сброс счетчика не переиспользует номер.
    const attempt =
      Math.max(
        state.attempts[key] ?? 0,
        await highestNumbered(
          ctx.paths.gatesDir,
          `${key}-`,
          repoPath(ctx, ctx.paths.gatesDir),
        ),
      ) + 1;
    const timeoutMs = await commandTimeout(ctx, cmd);
    const outcome = await runGreenGate({
      cwd: ctx.root,
      timeoutMs,
      bolt: ctx.bolt,
      round,
      attempt,
      config: state.config,
      lock,
      baseCommit: state.base_commit,
      gatesDir: repoPath(ctx, ctx.paths.gatesDir),
      now: ctx.clock,
    });
    const now = nowOf(ctx);
    const ref = refOf(ctx, outcome);
    const artifacts = [
      repoPath(ctx, outcome.reportPath),
      repoPath(ctx, ctx.paths.statePath),
    ];
    const details = {
      gate: "green",
      attempt,
      exit_code: outcome.exitCode,
      report: ref.path,
      failing_tests: outcome.report.failing_tests ?? [],
      flaky_tests: outcome.report.flaky_tests ?? [],
      problems: outcome.report.problems ?? [],
    };
    if (outcome.exitCode === GATE_EXIT.TAMPER) {
      const tampered = escalated({ ...state, last_green: ref }, now, {
        kind: "tamper",
        reasons: ["tamper"],
        summary: `locked tests changed: ${[
          ...(outcome.report.tamper?.modified ?? []),
          ...(outcome.report.tamper?.added ?? []),
          ...(outcome.report.tamper?.removed ?? []),
        ].join(", ")}`,
      });
      await saveState(ctx, tampered);
      return reply(ctx, tampered, "green", {
        exitCode: GATE_EXIT.TAMPER,
        artifacts,
        result: { ...details, tamper: outcome.report.tamper ?? null },
        lines: ["green gate: locked tests were changed outside the gate"],
      });
    }
    if (outcome.exitCode !== GATE_EXIT.PASS) {
      const failed = failAttempt(
        { ...state, last_green: ref },
        key,
        state.config.loop.max_green_attempts,
        now,
        "green",
        attempt,
      );
      await saveState(ctx, failed.state);
      return reply(ctx, failed.state, "green", {
        exitCode: failed.escalated ? GATE_EXIT.ESCALATE : GATE_EXIT.FAIL,
        artifacts,
        result: { ...details, escalated: failed.escalated },
        lines: [
          `green gate failed (attempt ${String(attempt)}): ${[...details.failing_tests, ...details.flaky_tests, ...details.problems].join("; ")}`,
        ],
      });
    }
    if (inFixPass(state)) {
      return finishFixPass(ctx, state, { ref, lock, artifacts, details, now });
    }
    let next: LoopState = {
      ...state,
      last_green: ref,
      round: round + 1,
    };
    next = moveTo(
      next,
      "verifying",
      now,
      "green",
      `round ${String(round + 1)}`,
    );
    const human = state.config.checkpoints.implement === "human" && round === 0;
    if (human) {
      next = escalated(next, now, {
        kind: "checkpoint",
        reasons: ["checkpoint-implement"],
        summary:
          "stage 3 requires a human checkpoint (checkpoints.implement: human)",
        resume_phase: "verifying",
      });
    }
    await saveState(ctx, next);
    return reply(ctx, next, "green", {
      artifacts,
      result: { ...details, reviewed_tree: ref.reviewed_tree },
      lines: [`green gate passed; reviewed tree ${ref.reviewed_tree ?? ""}`],
    });
  });
}
