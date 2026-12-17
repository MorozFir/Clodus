// EN: Brief of a bolt run: `memory-bank/bolts/<bolt-id>/run/brief.md` of the coordinator root.
// RU: Задание запуска болта: `memory-bank/bolts/<bolt-id>/run/brief.md` в корне координатора.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { subagentCommandPrefix } from "../hook/worker-profile.js";
import { workerEnvironment } from "./launch.js";
import { completionCommand } from "./profile.js";
import { RunConfigError, type Backend } from "./types.js";

// EN: Repository-relative directory of the bolt type definitions.
// RU: Каталог определений типов болтов относительно корня репозитория.
export const BOLT_TYPES_DIR =
  ".specsmd/aidlc/templates/construction/bolt-types";

export interface BriefInput {
  readonly root: string;
  readonly bolt: string;
  readonly intent: string;
  readonly unit: string;
  readonly type: string;
  readonly stories: readonly string[];
  readonly worktree: string;
  readonly backend: Backend;
  // EN: The launch applies the permission profile and the worker marker; `false` for the single-step launch of a client
  // EN: other than the subagent client. Absent means `true`.
  // RU: Запуск применяет профиль разрешений и маркер рабочего; `false` для одношагового запуска клиента, отличного от
  // RU: клиента субагентов. Отсутствие означает `true`.
  readonly profileEnforced?: boolean;
  // EN: A previous worker ended before the bolt was complete: the worktree may be partially done.
  // RU: Предыдущий рабочий завершился до завершения болта: worktree может быть выполнен частично.
  readonly partial?: boolean;
}

/**
 * EN: Path of the definition of a bolt type below `root`.
 * RU: Путь определения типа болта внутри `root`.
 */
export function boltTypeFile(root: string, type: string): string {
  return join(root, BOLT_TYPES_DIR, `${type}.md`);
}

/**
 * EN: The `Stage N: <name>` headings of a bolt type definition, in order; a missing definition is a `RunConfigError`.
 * RU: Заголовки `Stage N: <name>` определения типа болта по порядку; отсутствующее определение - `RunConfigError`.
 */
export async function boltTypeStages(
  root: string,
  type: string,
): Promise<string[]> {
  const file = boltTypeFile(root, type);
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch (error) {
    throw new RunConfigError(
      `bolt type ${type}: read definition ${file}: ${(error as Error).message}`,
      { cause: error },
    );
  }
  return [...text.matchAll(/^### (Stage \d+: .+)$/gm)].map((match) =>
    (match[1] ?? "").trim(),
  );
}

function markerSection(input: BriefInput): string[] {
  if (input.backend === "orca" && input.profileEnforced === false) {
    return [
      "You are an Orca bolt worker started directly by Orca: no permission profile and no worker marker are applied,",
      "so keep to the rules below yourself; every action outside the paths of the bolt goes to the coordinator.",
    ];
  }
  if (input.backend === "orca") {
    return [
      "You are an Orca bolt worker. The launch command of your terminal sets these variables in your environment:",
      "",
      ...workerEnvironment(input.bolt, input.root).map((word) => `    ${word}`),
      "",
      "The hooks and `aidlc-gate` recognise you by them. Never unset, override or export `AIDLC_ROLE`,",
      "`AIDLC_BACKEND`, `AIDLC_BOLT` or `AIDLC_COORDINATOR_ROOT`.",
    ];
  }
  if (input.backend === "subagent") {
    return [
      "You are a subagent bolt worker (agent type `aidlc-bolt-worker`); the hooks recognise you by the `agent_id`",
      "of their input. Subagents share the environment and the working directory of the coordinator, so every Bash",
      "command must start with this literal prefix (the hook denies any other command):",
      "",
      `    ${subagentCommandPrefix(input.worktree, input.bolt)}`,
      "",
      "Never unset or override `AIDLC_ROLE`, `AIDLC_BACKEND`, `AIDLC_BOLT` or `AIDLC_COORDINATOR_ROOT`.",
    ];
  }
  return [
    "This bolt runs in the coordinator session (backend `session`): no worker marker applies; the checkpoints are",
    "asked in this session.",
  ];
}

function questionLines(backend: Backend): string[] {
  if (backend === "subagent") {
    return [
      "- Every question goes to the coordinator, never to a local prompt: end your turn with a `needs-decision`",
      "  result that states the question, the options and your recommendation; the coordinator continues you with",
      "  the answer.",
    ];
  }
  if (backend === "orca") {
    return [
      "- Every question goes to the coordinator, never to a local prompt: ask it with `aidlc-run ask` (or the",
      "  orchestration `ask` of your dispatch) and wait for the reply.",
    ];
  }
  return [
    "- Questions of the bolt are asked by the coordinator session itself; checkpoints stay human decisions.",
  ];
}

// EN: The order of the end of a bolt: the record is completed and committed in the worktree first, then the coordinator
// EN: ends the run with `aidlc-run finish`, which a worker never runs.
// RU: Порядок завершения болта: сначала запись завершается и коммитится в worktree, затем координатор завершает запуск
// RU: командой `aidlc-run finish`, которую рабочий никогда не запускает.
function completionLines(input: BriefInput): string[] {
  const complete = [
    `- When the last stage is done, complete the bolt record in the worktree with \`${completionCommand(input.root, input.bolt)}\``,
    "  and make sure the completion is committed on the bolt branch (`status: complete` in `bolt.md`, commit of stage",
    "  `complete`).",
  ];
  if (input.backend === "session") {
    return [
      ...complete,
      "- Then the coordinator session ends the run and integrates the bolt with `aidlc-run finish`, which refuses a",
      "  record that is not complete and committed.",
    ];
  }
  return [
    ...complete,
    "- Then report the outcome of the bolt to the coordinator; the coordinator ends the run and integrates the bolt with",
    "  `aidlc-run finish`, which refuses a record that is not complete and committed. Never run `aidlc-run finish`",
    "  yourself: it is refused under the worker role.",
  ];
}

/**
 * EN: Text of the brief: bolt, intent, unit, type, stories, worktree and backend; the worker marker of the backend;
 * EN: the rules (questions and out-of-profile actions go to the coordinator as an escalation, never a local prompt;
 * EN: human decisions stay with the coordinator; one review round at the end of the bolt; the record of the bolt is
 * EN: completed and committed in the worktree before the coordinator ends the run with `aidlc-run finish`); the stages
 * EN: of the bolt type in order.
 * RU: Текст задания: болт, намерение, модуль, тип, истории, worktree и бэкенд; маркер рабочего для бэкенда; правила
 * RU: (вопросы и действия вне профиля уходят координатору как эскалация, никогда в локальный запрос; решения человека
 * RU: остаются за координатором; один раунд проверки в конце болта; запись болта завершается и коммитится в worktree до
 * RU: того, как координатор завершит запуск командой `aidlc-run finish`); стадии типа болта по порядку.
 */
export async function renderBrief(input: BriefInput): Promise<string> {
  const stages = await boltTypeStages(input.root, input.type);
  const definition = `${BOLT_TYPES_DIR}/${input.type}.md`;
  const profile = `memory-bank/bolts/${input.bolt}/run/permissions.json`;
  const lines = [
    `# Bolt run brief: ${input.bolt}`,
    "",
    "Read this file completely and follow it until the bolt is complete.",
    "",
    "## Bolt",
    "",
    `- Bolt: ${input.bolt}`,
    `- Intent: ${input.intent}`,
    `- Unit: ${input.unit}`,
    `- Bolt type: ${input.type} (definition: \`${definition}\`)`,
    `- Stories: ${input.stories.length === 0 ? "none" : input.stories.join(", ")}`,
    `- Worktree: ${input.worktree}`,
    `- Backend: ${input.backend}`,
    input.profileEnforced === false
      ? "- Permission profile: none (single-step Orca launch of the client)"
      : `- Permission profile: \`${profile}\` of the coordinator root ${input.root}`,
    "",
    ...(input.partial === true
      ? [
          "## Continued run",
          "",
          "A previous worker on another client ended before this bolt was complete. The work in the worktree may be",
          "partially done: read `bolt.md`, the artifacts of the bolt and `git status` first, keep the finished work and",
          "continue from the recorded stage instead of starting over.",
          "",
        ]
      : []),
    "## Worker marker",
    "",
    ...markerSection(input),
    "",
    "## Rules",
    "",
    `- Work only inside the worktree ${input.worktree}; commit each stage with \`aidlc-git\`.`,
    ...questionLines(input.backend),
    "- An action outside the permission profile is denied without a prompt. Do not work around a denial: escalate it",
    "  to the coordinator with the action, the reason and what you need, and continue with the remaining work.",
    "- Checkpoints, approvals and other human decisions are taken by the coordinator; never record them yourself.",
    "- A verified bolt runs a single review round, at the end of the bolt after the green gate: CP-A, CP-B, gate",
    "  resumes and procedural conflicts are recorded by recommendation (`--recommendation`, reason `review after bolt",
    "  end`); every finding is settled at CP-C; spec-wrong conflicts, scope changes and abort go to the coordinator at",
    "  once.",
    ...completionLines(input),
    "",
    "## Stages",
    "",
    `Run the stages of \`${definition}\` in this order; each stage follows its section of the definition:`,
    "",
    ...stages.map((stage, index) => `${String(index + 1)}. ${stage}`),
    "",
  ];
  return lines.join("\n");
}
