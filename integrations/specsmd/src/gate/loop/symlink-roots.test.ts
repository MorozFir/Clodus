// EN: Event log root of a decision taken in a bolt worktree (story decision-log-root-inside-bolt-worktree): a trusted
// EN: topic worktree whose real path equals or lies below the bolt worktree is never the log root; the main work tree
// EN: follows, or the decision is refused with exit 3. A trusted root outside the bolt worktree stays the log root.
// RU: Корень журнала событий для решения в рабочем дереве болта (история decision-log-root-inside-bolt-worktree):
// RU: доверенное тематическое рабочее дерево, реальный путь которого совпадает с рабочим деревом болта или лежит внутри
// RU: него, никогда не становится корнем журнала; следует главное рабочее дерево, либо решение отклоняется с кодом 3.
// RU: Доверенный корень вне рабочего дерева болта остается корнем журнала.
import { mkdirSync, realpathSync, symlinkSync } from "node:fs";
import { isAbsolute, join, relative, sep } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TrustedLevel } from "../../autonomy/trusted-root.js";
import type { CommandContext } from "../../shared/cli.js";
import { createLogger } from "../../shared/log.js";
import {
  cleanupTempDirs,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  authorizeGateDecision,
  ConditionError,
  type DecisionRequest,
  type GateContext,
} from "./context.js";
import { boltPaths } from "./paths.js";
import { BOLT, NOW, Project } from "./test-helpers.js";

// EN: Root that the trusted level names as `coordinatorRoot`; set by each test before the decision.
// RU: Корень, который доверенный уровень называет `coordinatorRoot`; задается каждым тестом до решения.
const trusted = vi.hoisted(() => ({ root: null as string | null }));

vi.mock("../../autonomy/trusted-root.js", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../autonomy/trusted-root.js")>();
  return {
    ...actual,
    resolveTrustedLevel: (): Promise<TrustedLevel> =>
      Promise.resolve({
        status: "trusted",
        level: "supervised",
        source: trusted.root ?? "",
        coordinatorRoot: trusted.root,
      }),
  };
});

afterEach(() => {
  trusted.root = null;
  cleanupTempDirs();
});

const INTENT = "demo-intent-1a2b3c4d";
const BOLT_MD = `memory-bank/bolts/${BOLT}/bolt.md`;
const INTENT_DIR = `memory-bank/intents/${INTENT}`;
const REQUIREMENTS = `${INTENT_DIR}/requirements.md`;
const BOLT_DIR = "wt";
const PROPERTY_TIMEOUT_MS = 60_000;

const REQUEST: DecisionRequest = {
  decidedBy: "human",
  kind: "checkpoint",
  command: "checkpoint plan",
  isBudgetRaise: false,
  question: null,
  recommendation: false,
};

interface Bench {
  readonly project: Project;
  // EN: Real path of the main work tree on `main`. RU: Реальный путь главного рабочего дерева на `main`.
  readonly main: string;
  // EN: Directory that holds the bolt worktree `wt`. RU: Каталог, содержащий рабочее дерево болта `wt`.
  readonly parent: string;
  readonly worktree: string;
  // EN: Directory outside both work trees for symlinks. RU: Каталог вне обоих рабочих деревьев для символических ссылок.
  readonly links: string;
}

// EN: Writes `memory-bank/intents/<intent>/requirements.md` below `dir`, so `dir` holds the intent.
// RU: Записывает `memory-bank/intents/<intent>/requirements.md` в `dir`, так что `dir` содержит намерение.
function holdIntent(dir: string): string {
  writeFiles(dir, {
    [REQUIREMENTS]: `---\nintent: ${INTENT}\nstatus: construction\nautonomy: supervised\n---\n\n# Requirements\n`,
  });
  return dir;
}

// EN: A main work tree on `main` holding the intent and a bolt worktree `<parent>/wt` on `bolt/<bolt>` created from it.
// RU: Главное рабочее дерево на `main` с намерением и рабочее дерево болта `<parent>/wt` на `bolt/<bolt>`, созданное
// RU: из него.
function bench(): Bench {
  const project = new Project();
  const main = realpathSync(project.root);
  project.write({
    [BOLT_MD]: `---\nid: ${BOLT}\nunit: demo-unit\nintent: ${INTENT}\nstatus: in-progress\ntype: tdd-verified-construction-bolt\n---\n\n# Bolt\n`,
  });
  holdIntent(main);
  project.commitAll("attach the bolt to the intent");
  const parent = realpathSync(makeTempDir("aidlc-bolt-wt-"));
  const worktree = join(parent, BOLT_DIR);
  project.git("worktree", "add", "-q", "-b", `bolt/${BOLT}`, worktree);
  const links = realpathSync(makeTempDir("aidlc-links-"));
  return { project, main, parent, worktree, links };
}

// EN: The main work tree moves to a branch without the intent; the bolt worktree keeps it.
// RU: Главное рабочее дерево переходит на ветку без намерения; рабочее дерево болта его сохраняет.
function mainLacksIntent(b: Bench): void {
  b.project.git("checkout", "-q", "-b", "without-intent");
  b.project.git("rm", "-rq", INTENT_DIR);
  b.project.git("commit", "-q", "-m", "drop the intent");
}

function commandContext(cwd: string): CommandContext {
  return {
    command: ["checkpoint"],
    positionals: [],
    json: true,
    logger: createLogger({ write: () => undefined }),
    cwd,
    env: {},
    getString: () => undefined,
    requireString: (name) => {
      throw new Error(`--${name} is not set`);
    },
    getStrings: () => [],
    getFlag: () => false,
  };
}

function gateContext(b: Bench): GateContext {
  return {
    root: b.worktree,
    bolt: BOLT,
    paths: boltPaths(b.worktree, BOLT),
    cmd: commandContext(b.worktree),
    clock: () => new Date(NOW),
  };
}

// EN: Authorises a human checkpoint in the bolt worktree with `root` as the trusted coordinator root.
// RU: Проверяет контрольную точку человека в рабочем дереве болта с `root` как доверенным корнем координатора.
function decideWithTrustedRoot(
  b: Bench,
  root: string,
): ReturnType<typeof authorizeGateDecision> {
  trusted.root = root;
  return authorizeGateDecision(gateContext(b), REQUEST);
}

// EN: Whether the real path of `path` equals `dir` or lies below it.
// RU: Совпадает ли реальный путь `path` с `dir` или лежит ли внутри него.
function isWithin(path: string, dir: string): boolean {
  const rel = relative(dir, realpathSync(path));
  return (
    rel === "" ||
    (rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
  );
}

function makeDir(path: string): string {
  mkdirSync(path, { recursive: true });
  return path;
}

function link(target: string, path: string): string {
  symlinkSync(target, path, "dir");
  return path;
}

const nestedInside = (b: Bench): string =>
  holdIntent(join(b.worktree, "nested", "topic"));

const symlinkToInside = (b: Bench): string =>
  link(nestedInside(b), join(b.links, "topic"));

const throughLinkToWorktree = (b: Bench): string => {
  nestedInside(b);
  return `${link(b.worktree, join(b.links, "into"))}/nested/topic`;
};

const throughLinkToParent = (b: Bench): string => {
  nestedInside(b);
  return `${link(b.parent, join(b.links, "up"))}/${BOLT_DIR}/nested/topic`;
};

// EN: The decision must log into the main work tree, not into the trusted root inside the bolt worktree.
// RU: Решение должно записываться в главное рабочее дерево, а не в доверенный корень внутри рабочего дерева болта.
async function expectMainLogRoot(prepare: (b: Bench) => string): Promise<void> {
  const b = bench();
  const root = prepare(b);

  const decision = await decideWithTrustedRoot(b, root);

  expect(decision.log).toEqual({ root: b.main, intent: INTENT });
}

// EN: Without the intent in the main work tree the decision must be refused with exit 3.
// RU: Без намерения в главном рабочем дереве решение должно быть отклонено с кодом 3.
async function expectRefusedWithoutMainIntent(
  prepare: (b: Bench) => string,
): Promise<void> {
  const b = bench();
  const root = prepare(b);
  mainLacksIntent(b);

  const outcome = await decideWithTrustedRoot(b, root).then(
    (decision) => ({ kind: "authorised", decision }) as const,
    (error: unknown) => ({ kind: "rejected", error }) as const,
  );

  expect(outcome.kind, JSON.stringify(outcome)).toBe("rejected");
  const error = outcome.kind === "rejected" ? outcome.error : null;
  expect(error instanceof ConditionError, String(error)).toBe(true);
  expect(error instanceof ConditionError ? error.exitCode : null).toBe(3);
}

// EN: `fc.check` returns the run details instead of throwing, so a counterexample is reported by an assertion.
// RU: `fc.check` возвращает сведения о прогоне вместо исключения, поэтому контрпример сообщается проверкой.
function expectNoCounterexample<Ts>(details: fc.RunDetails<Ts>): void {
  const failure =
    details.errorInstance instanceof Error
      ? details.errorInstance.message
      : String(details.errorInstance);
  expect(
    details.failed,
    `counterexample ${JSON.stringify(details.counterexample)}: ${failure}`,
  ).toBe(false);
}

describe("decision-log-root-inside-bolt-worktree#AC-1: a trusted root equal to or inside the bolt worktree is not the log root", () => {
  it("authorizeGateDecision logs into the main work tree when the trusted root is a directory inside the bolt worktree", async () => {
    await expectMainLogRoot(nestedInside);
  });

  it("authorizeGateDecision logs into the main work tree when the trusted root is a symlink outside the bolt worktree that points to a directory inside it", async () => {
    await expectMainLogRoot(symlinkToInside);
  });

  it("authorizeGateDecision logs into the main work tree when the trusted root passes a symlink to the bolt worktree and ends inside it", async () => {
    await expectMainLogRoot(throughLinkToWorktree);
  });

  it("authorizeGateDecision logs into the main work tree when the trusted root passes a symlink to the directory holding the bolt worktree and ends inside it", async () => {
    await expectMainLogRoot(throughLinkToParent);
  });

  it("authorizeGateDecision refuses the decision with exit 3 when the trusted root is a directory inside the bolt worktree and the main work tree lacks the intent", async () => {
    await expectRefusedWithoutMainIntent(nestedInside);
  });

  it("authorizeGateDecision refuses the decision with exit 3 when the trusted root is a symlink to a directory inside the bolt worktree and the main work tree lacks the intent", async () => {
    await expectRefusedWithoutMainIntent(symlinkToInside);
  });

  it(
    "property: for any trusted root whose real path equals or lies below the bolt worktree the log root neither equals nor lies below the bolt worktree",
    async () => {
      const b = bench();
      const toWorktree = link(b.worktree, join(b.links, "to-worktree"));
      const toParent = link(b.parent, join(b.links, "to-parent"));
      const forms = fc.record({
        anchor: fc.constantFrom("real", "link-to-worktree", "link-to-parent"),
        segments: fc.array(fc.constantFrom("a", "b", "c"), { maxLength: 2 }),
        isDotted: fc.boolean(),
      });

      const details = await fc.check(
        fc.asyncProperty(forms, async ({ anchor, segments, isDotted }) => {
          makeDir(join(b.worktree, "x"));
          holdIntent(makeDir(join(b.worktree, ...segments)));
          const base =
            anchor === "real"
              ? b.worktree
              : anchor === "link-to-worktree"
                ? toWorktree
                : `${toParent}/${BOLT_DIR}`;
          const root = [
            base,
            ...(isDotted ? ["x", ".."] : []),
            ...segments,
          ].join("/");

          const decision = await decideWithTrustedRoot(b, root);

          expect(decision.log, root).not.toBeNull();
          const logRoot = decision.log?.root ?? b.worktree;
          expect(isWithin(logRoot, b.worktree), `${root} -> ${logRoot}`).toBe(
            false,
          );
          expect(logRoot).toBe(b.main);
        }),
        { numRuns: 30 },
      );

      expectNoCounterexample(details);
    },
    PROPERTY_TIMEOUT_MS,
  );
});

describe("decision-log-root-inside-bolt-worktree#AC-2: a trusted root outside the bolt worktree stays the log root", () => {
  it("authorizeGateDecision logs into a trusted root outside the bolt worktree while a trusted root inside it falls to the main work tree", async () => {
    const b = bench();
    const outside = holdIntent(realpathSync(makeTempDir("aidlc-topic-")));
    const inside = nestedInside(b);

    const outsideDecision = await decideWithTrustedRoot(b, outside);
    const insideDecision = await decideWithTrustedRoot(b, inside);

    expect(outsideDecision.log).toEqual({ root: outside, intent: INTENT });
    expect(insideDecision.log).toEqual({ root: b.main, intent: INTENT });
  });

  it("authorizeGateDecision logs into a trusted root named through a symlink that resolves outside the bolt worktree while a symlink resolving inside it falls to the main work tree", async () => {
    const b = bench();
    const outside = link(
      holdIntent(realpathSync(makeTempDir("aidlc-topic-"))),
      join(b.links, "outside"),
    );
    const inside = symlinkToInside(b);

    const outsideDecision = await decideWithTrustedRoot(b, outside);
    const insideDecision = await decideWithTrustedRoot(b, inside);

    expect(outsideDecision.log).toEqual({ root: outside, intent: INTENT });
    expect(insideDecision.log).toEqual({ root: b.main, intent: INTENT });
  });

  it("authorizeGateDecision logs into a sibling directory whose name starts with the bolt worktree name while a directory of that name inside the bolt worktree falls to the main work tree", async () => {
    const b = bench();
    const sibling = holdIntent(join(b.parent, `${BOLT_DIR}-other`));
    const inside = holdIntent(join(b.worktree, `${BOLT_DIR}-other`));

    const outsideDecision = await decideWithTrustedRoot(b, sibling);
    const insideDecision = await decideWithTrustedRoot(b, inside);

    expect(outsideDecision.log).toEqual({ root: sibling, intent: INTENT });
    expect(insideDecision.log).toEqual({ root: b.main, intent: INTENT });
  });

  it(
    "property: for any trusted root whose real path lies outside the bolt worktree the log root is that trusted root while the same form inside the bolt worktree falls to the main work tree",
    async () => {
      const b = bench();
      const topic = realpathSync(makeTempDir("aidlc-topic-"));
      const sibling = makeDir(join(b.parent, `${BOLT_DIR}-other`));
      const toTopic = link(topic, join(b.links, "to-topic"));
      const toWorktree = link(b.worktree, join(b.links, "to-worktree"));
      const forms = fc.record({
        anchor: fc.constantFrom("real", "link", "name-prefix"),
        segments: fc.array(fc.constantFrom("a", "b", "c"), { maxLength: 2 }),
        isDotted: fc.boolean(),
      });

      const details = await fc.check(
        fc.asyncProperty(forms, async ({ anchor, segments, isDotted }) => {
          const tail = [...(isDotted ? ["x", ".."] : []), ...segments];
          const outsideRoot = anchor === "name-prefix" ? sibling : topic;
          const insideRoot =
            anchor === "name-prefix"
              ? join(b.worktree, `${BOLT_DIR}-other`)
              : b.worktree;
          makeDir(join(outsideRoot, "x"));
          makeDir(join(insideRoot, "x"));
          holdIntent(makeDir(join(outsideRoot, ...segments)));
          holdIntent(makeDir(join(insideRoot, ...segments)));
          const outside = [
            anchor === "link" ? toTopic : outsideRoot,
            ...tail,
          ].join("/");
          const inside = [
            anchor === "link" ? toWorktree : insideRoot,
            ...tail,
          ].join("/");

          const outsideDecision = await decideWithTrustedRoot(b, outside);
          const insideDecision = await decideWithTrustedRoot(b, inside);

          expect(outsideDecision.log).toEqual({
            root: outside,
            intent: INTENT,
          });
          expect(insideDecision.log, inside).toEqual({
            root: b.main,
            intent: INTENT,
          });
        }),
        { numRuns: 30 },
      );

      expectNoCounterexample(details);
    },
    PROPERTY_TIMEOUT_MS,
  );
});
