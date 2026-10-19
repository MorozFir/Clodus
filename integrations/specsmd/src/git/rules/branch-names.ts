import { UsageError } from "../../shared/errors.js";
import type { GitConfig } from "../config/config.js";
import { RefusalError } from "../errors.js";
import { assertIdentifier, boltSegment, parseIntentId } from "../ids/ids.js";

// EN: Branch names: one builder from ids and one classifier shared by the CLI and the guards.
// RU: Имена веток: один построитель по идентификаторам и один классификатор, общие для CLI и защит.

export type Stage = "inception" | "construction" | "operations";

/**
 * EN: Input of `buildBranchName`; `bolt` is required for the construction stage.
 * RU: Входные данные `buildBranchName`; `bolt` обязателен для стадии construction.
 */
export interface BranchSpec {
  readonly topic: string;
  readonly stage: Stage;
  readonly intent: string;
  readonly bolt?: string;
}

export type BranchKind =
  "topic" | "work" | "bolt" | "release" | "hotfix" | "protected" | "invalid";

/**
 * EN: Classification of a branch name; work names carry their parts (`segment` is the bolt segment), bolt names the
 * EN: bolt id.
 * RU: Классификация имени ветки; рабочие имена содержат свои части (`segment` - сегмент болта), имена болтов - id болта.
 */
export interface BranchClassification {
  readonly kind: BranchKind;
  readonly bolt?: string;
  readonly topic?: string;
  readonly stage?: Stage;
  readonly segment?: string;
  readonly intent?: string;
  readonly problems?: readonly string[];
}

const KEBAB = "[a-z0-9]+(?:-[a-z0-9]+)*";
const TOPIC = new RegExp(`^(?:feature|fix)/${KEBAB}$`);
const HOTFIX = new RegExp(`^hotfix/${KEBAB}$`);
const RELEASE = /^release\/\d+\.\d+\.\d+$/;
const IDENTIFIER = new RegExp(`^${KEBAB}$`);
const BOLT_PREFIX = "bolt/";
const STAGES: readonly Stage[] = ["inception", "construction", "operations"];

function isStage(value: string): value is Stage {
  return (STAGES as readonly string[]).includes(value);
}

function isTopicName(name: string): boolean {
  return TOPIC.test(name) || HOTFIX.test(name) || RELEASE.test(name);
}

/**
 * EN: Builds the work branch name; refuses (exit 3) a name longer than `name_max_length`, naming the ids to shorten.
 * RU: Строит имя рабочей ветки; отказывает (код 3) при длине больше `name_max_length`, называя сокращаемые идентификаторы.
 */
export function buildBranchName(spec: BranchSpec, config: GitConfig): string {
  if (!isTopicName(spec.topic)) {
    throw new UsageError(
      `invalid topic branch "${spec.topic}": expected feature/<name>, fix/<name>, hotfix/<name> or release/<major>.<minor>.<patch>`,
    );
  }
  assertIdentifier(spec.intent, "intent id");
  const parts = [spec.topic, spec.stage];
  const named = [`topic "${spec.topic}"`];
  if (spec.stage === "construction") {
    if (spec.bolt === undefined) {
      throw new UsageError("bolt id is required for the construction stage");
    }
    assertIdentifier(spec.bolt, "bolt id");
    const segment = boltSegment(spec.bolt, spec.intent);
    parts.push(segment);
    named.push(`bolt segment "${segment}"`);
  }
  parts.push(spec.intent);
  named.push(`intent "${spec.intent}"`);
  const name = parts.join("--");
  if (name.length > config.name_max_length) {
    throw new RefusalError(
      `branch name "${name}" has ${String(name.length)} characters, name_max_length is ${String(config.name_max_length)}; shorten the ids: ${named.join(", ")}`,
    );
  }
  return name;
}

/**
 * EN: Builds the branch `bolt/<bolt-id>` of an isolated bolt from its id; refuses (exit 3) a name longer than
 * EN: `name_max_length`, naming the bolt id to shorten.
 * RU: Строит ветку `bolt/<bolt-id>` изолированного болта по его id; отказывает (код 3) при длине больше
 * RU: `name_max_length`, называя id болта, который нужно сократить.
 */
export function buildBoltBranchName(bolt: string, config: GitConfig): string {
  assertIdentifier(bolt, "bolt id");
  const name = `${BOLT_PREFIX}${bolt}`;
  if (name.length > config.name_max_length) {
    throw new RefusalError(
      `branch name "${name}" has ${String(name.length)} characters, name_max_length is ${String(config.name_max_length)}; shorten the bolt id "${bolt}"`,
    );
  }
  return name;
}

function invalid(name: string, reason: string): BranchClassification {
  return { kind: "invalid", problems: [`"${name}": ${reason}`] };
}

/**
 * EN: Classifies any branch name as topic, work, bolt, release, hotfix, protected or invalid.
 * RU: Классифицирует любое имя ветки: topic, work, bolt, release, hotfix, protected или invalid.
 */
export function classifyBranchName(
  name: string,
  config: GitConfig,
): BranchClassification {
  if (config.protected_branches.includes(name)) {
    return { kind: "protected" };
  }
  if (TOPIC.test(name)) {
    return { kind: "topic", topic: name };
  }
  if (HOTFIX.test(name)) {
    return { kind: "hotfix", topic: name };
  }
  if (RELEASE.test(name)) {
    return { kind: "release", topic: name };
  }
  if (name.startsWith(BOLT_PREFIX)) {
    const bolt = name.slice(BOLT_PREFIX.length);
    return IDENTIFIER.test(bolt)
      ? { kind: "bolt", bolt }
      : invalid(
          name,
          "bolt branch names are bolt/<bolt-id> with a lowercase kebab-case bolt id",
        );
  }
  const parts = name.split("--");
  const [topic = "", stage = ""] = parts;
  if (parts.length < 3 || !isTopicName(topic)) {
    return invalid(
      name,
      "not a protected, topic, release, hotfix or work branch name",
    );
  }
  if (!isStage(stage)) {
    return invalid(name, `unknown stage "${stage}"`);
  }
  const construction = stage === "construction";
  if (parts.length !== (construction ? 4 : 3)) {
    return invalid(
      name,
      construction
        ? "construction names are <topic>--construction--<bolt>--<intent>"
        : `${stage} names are <topic>--${stage}--<intent>`,
    );
  }
  const intent = parts.at(-1) ?? "";
  const segment = construction ? (parts[2] ?? "") : undefined;
  if (
    !IDENTIFIER.test(intent) ||
    (segment !== undefined && !IDENTIFIER.test(segment))
  ) {
    return invalid(name, "ids must be lowercase kebab-case");
  }
  const parsedIntent = parseIntentId(intent);
  if (
    segment !== undefined &&
    !("legacy" in parsedIntent) &&
    segment.endsWith(`-${parsedIntent.hash}`)
  ) {
    return invalid(
      name,
      "the intent hash must occur once, at the end; the bolt segment must not carry it",
    );
  }
  return {
    kind: "work",
    topic,
    stage,
    intent,
    ...(segment === undefined ? {} : { segment }),
  };
}

/**
 * EN: Worktree directory name of the git provider: the branch with `/` replaced by `-`.
 * RU: Имя каталога worktree для провайдера git: ветка с заменой `/` на `-`.
 */
export function worktreeDirName(branch: string): string {
  return branch.replaceAll("/", "-");
}
