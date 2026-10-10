import { existsSync } from "node:fs";
import { readFile, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import type {
  CommandContext,
  CommandOutcome,
  CommandSpec,
} from "../../shared/cli.js";
import { FrontmatterDocument } from "../../shared/frontmatter.js";
import { loadGitConfig, type GitConfig } from "../config/config.js";
import { RefusalError } from "../errors.js";
import { assertIdentifier } from "../ids/ids.js";
import { parseGitBlock, type GitBlock } from "../state/git-state.js";
import { defaultGitRun } from "../worktree/git-run.js";
import { refusing, repositoryRoot } from "./common.js";

// EN: Command `status`: where the work of an intent lives and what is merged.
// RU: Команда `status`: где находится работа интента и что слито.

type State = "integrated" | "unmerged" | "missing" | "legacy";

interface BranchEntry {
  readonly branch: string;
  readonly worktree: string | null;
  readonly provider: string | null;
  readonly state: State;
}

interface BoltEntry {
  readonly bolt: string;
  readonly provider: string | null;
  readonly branch: string | null;
  readonly worktree: string | null;
  readonly base_commit: string | null;
  readonly integrated_commit: string | null;
  readonly state: State;
}

interface IntentEntry {
  readonly intent: string;
  readonly legacy: boolean;
  readonly topic: BranchEntry | null;
  readonly inception: BranchEntry | null;
  readonly operations: BranchEntry | null;
  readonly bolts: BoltEntry[];
}

interface BoltRecord {
  readonly id: string;
  readonly intent: string;
  readonly git: GitBlock | undefined;
}

async function readText(file: string): Promise<string | undefined> {
  try {
    return await readFile(file, "utf8");
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") {
      return undefined;
    }
    throw error;
  }
}

async function directories(path: string): Promise<string[]> {
  let names: string[];
  try {
    names = await readdir(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw error;
  }
  const result: string[] = [];
  for (const name of names.sort()) {
    if ((await stat(join(path, name))).isDirectory()) {
      result.push(name);
    }
  }
  return result;
}

async function readBolts(root: string): Promise<BoltRecord[]> {
  const bolts: BoltRecord[] = [];
  for (const id of await directories(join(root, "memory-bank", "bolts"))) {
    const file = join(root, "memory-bank", "bolts", id, "bolt.md");
    const text = await readText(file);
    if (text === undefined) {
      continue;
    }
    const document = FrontmatterDocument.parse(text, { file });
    const intent = document.get("intent");
    if (typeof intent === "string") {
      bolts.push({ id, intent, git: parseGitBlock(document.get("git")) });
    }
  }
  return bolts;
}

async function isAncestor(
  root: string,
  commit: string,
  ref: string,
): Promise<boolean> {
  const result = await defaultGitRun(
    ["merge-base", "--is-ancestor", commit, ref],
    {
      cwd: root,
    },
  );
  return result.status === 0;
}

async function branchExists(root: string, branch: string): Promise<boolean> {
  const result = await defaultGitRun(
    ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`],
    { cwd: root },
  );
  return result.status === 0;
}

// EN: `missing` when the recorded worktree or branch is gone; otherwise `integrated` when the base contains the branch.
// RU: `missing`, если записанный worktree или ветка исчезли; иначе `integrated`, если база содержит ветку.
async function branchState(
  root: string,
  branch: string,
  worktree: string | null,
  baseRef: string,
): Promise<State> {
  if (worktree !== null && !existsSync(worktree)) {
    return "missing";
  }
  if (!(await branchExists(root, branch))) {
    return "missing";
  }
  return (await isAncestor(root, `refs/heads/${branch}`, baseRef))
    ? "integrated"
    : "unmerged";
}

function value(block: GitBlock, key: string): string | null {
  const item = block[key];
  return item === undefined || item === "" ? null : item;
}

async function entryOf(
  root: string,
  block: GitBlock,
  stage: "topic" | "inception" | "operations",
  baseRef: string,
): Promise<BranchEntry | null> {
  const branch = value(block, `${stage}_branch`);
  if (branch === null) {
    return null;
  }
  const worktree = value(block, `${stage}_worktree`);
  return {
    branch,
    worktree,
    provider: value(block, "provider"),
    state: await branchState(root, branch, worktree, baseRef),
  };
}

async function boltEntry(
  root: string,
  record: BoltRecord,
): Promise<BoltEntry | undefined> {
  const block = record.git;
  if (block === undefined) {
    return undefined;
  }
  const worktree = value(block, "worktree");
  const branch = value(block, "branch");
  const integrated = value(block, "integrated_commit");
  const live =
    branch !== null &&
    (worktree === null || existsSync(worktree)) &&
    (await branchExists(root, branch));
  const state: State =
    integrated !== null ? "integrated" : live ? "unmerged" : "missing";
  return {
    bolt: record.id,
    provider: value(block, "provider"),
    branch,
    worktree,
    base_commit: value(block, "base_commit"),
    integrated_commit: integrated,
    state,
  };
}

async function intentEntry(
  root: string,
  config: GitConfig,
  intent: string,
  bolts: readonly BoltRecord[],
): Promise<IntentEntry> {
  const file = join(root, "memory-bank", "intents", intent, "requirements.md");
  const text = await readText(file);
  const block =
    text === undefined
      ? undefined
      : parseGitBlock(FrontmatterDocument.parse(text, { file }).get("git"));
  const own = bolts.filter((bolt) => bolt.intent === intent);
  if (block === undefined) {
    return {
      intent,
      legacy: true,
      topic: null,
      inception: null,
      operations: null,
      bolts: own.map((bolt) => ({
        bolt: bolt.id,
        provider: null,
        branch: null,
        worktree: null,
        base_commit: null,
        integrated_commit: null,
        state: "legacy",
      })),
    };
  }
  const baseRef = `${config.remote}/${value(block, "base_branch") ?? config.base_branch}`;
  const entries: BoltEntry[] = [];
  for (const bolt of own) {
    const entry = await boltEntry(root, bolt);
    if (entry !== undefined) {
      entries.push(entry);
    }
  }
  return {
    intent,
    legacy: false,
    topic: await entryOf(root, block, "topic", baseRef),
    inception: await entryOf(root, block, "inception", baseRef),
    operations: await entryOf(root, block, "operations", baseRef),
    bolts: entries,
  };
}

const cell = (item: string | null): string => item ?? "-";

function textOf(entries: readonly IntentEntry[]): string {
  const lines: string[] = [];
  for (const intent of entries) {
    lines.push(`intent ${intent.intent}${intent.legacy ? " (legacy)" : ""}`);
    for (const [stage, entry] of [
      ["topic", intent.topic],
      ["inception", intent.inception],
      ["operations", intent.operations],
    ] as const) {
      if (entry !== null) {
        lines.push(
          `  ${stage} ${entry.state} ${cell(entry.provider)} ${entry.branch} ${cell(entry.worktree)}`,
        );
      }
    }
    for (const bolt of intent.bolts) {
      lines.push(
        `  bolt ${bolt.bolt} ${bolt.state} ${cell(bolt.provider)} ${cell(bolt.branch)} ${cell(bolt.worktree)}`,
      );
    }
  }
  return lines.join("\n");
}

async function runStatus(context: CommandContext): Promise<CommandOutcome> {
  const requested = context.getString("intent");
  if (requested !== undefined) {
    assertIdentifier(requested, "intent id");
  }
  return refusing(context, async () => {
    const root = await repositoryRoot(context);
    const config = await loadGitConfig(root);
    const intentsDirectory = join(root, "memory-bank", "intents");
    const known = await directories(intentsDirectory);
    if (requested !== undefined && !known.includes(requested)) {
      throw new RefusalError(
        `intent ${requested} not found: ${join(intentsDirectory, requested)} does not exist`,
      );
    }
    const bolts = await readBolts(root);
    const intents: IntentEntry[] = [];
    for (const intent of requested === undefined ? known : [requested]) {
      intents.push(await intentEntry(root, config, intent, bolts));
    }
    return { result: { result: { intents } }, text: textOf(intents) };
  });
}

export function createStatusCommand(): CommandSpec {
  return {
    name: "status",
    summary: "Report the branches, worktrees and merge state of intents",
    options: {
      intent: {
        type: "string",
        description: "Intent id; every intent of the current tree when absent",
        valueName: "intent-id",
      },
    },
    run: runStatus,
  };
}
