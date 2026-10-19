// EN: Dispatcher of `aidlc-hook`: reads one JSON object from stdin, runs the entry and prints the protocol document. Exit
// EN: code 0 carries the decision; 1 is a non-blocking error. Exit code 2 is never used: for `PreToolUse` it blocks the call.
// RU: Диспетчер `aidlc-hook`: читает один JSON-объект со stdin, выполняет точку входа и печатает документ протокола. Код 0
// RU: несет решение; 1 - неблокирующая ошибка. Код 2 не используется: для `PreToolUse` он блокирует вызов.
import { parseHookInput } from "./input.js";
import {
  blockDocument,
  contextDocument,
  denyDocument,
  updateDocument,
} from "./output.js";
import { preToolUse, type HookEnv } from "./pre-tool-use.js";
import { mainStop, sessionStart } from "./session.js";
import { subagentStop } from "./subagent-stop.js";

export interface HookIo {
  readonly stdin: () => Promise<string>;
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
  readonly now?: () => string;
}

const ENTRIES = ["pre-tool-use", "subagent-stop", "stop", "session-start"];

const USAGE = `Usage: aidlc-hook <entry>

Reads one JSON object from stdin (hook protocol) and answers on stdout.

Entries:
  pre-tool-use    allow or deny a write tool call or a Bash command
  subagent-stop   keep a verifier or refuter role from finishing without a valid output file
  stop            keep the main session from stopping silently in an automatic phase
  session-start   inject the loop state of the active bolt into a new, resumed or compacted session
`;

// EN: Seconds precision, the format of `aidlc-gate` timestamps.
// RU: Точность до секунд, формат меток времени `aidlc-gate`.
const defaultNow = (): string =>
  new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

/**
 * EN: Runs one hook entry and returns the process exit code.
 * RU: Выполняет одну точку входа хука и возвращает код завершения процесса.
 */
export async function runHook(
  argv: readonly string[],
  io: HookIo,
): Promise<number> {
  const entry = argv[0];
  if (entry === "--help" || entry === "-h") {
    io.stdout(USAGE);
    return 0;
  }
  if (entry === undefined || !ENTRIES.includes(entry)) {
    io.stderr(
      `aidlc-hook: ${entry === undefined ? "an entry is required" : `unknown entry "${entry}"`}\n\n${USAGE}`,
    );
    return 1;
  }
  // EN: The only place where the hook reads the process environment; the rules get the snapshot through `HookEnv.vars`.
  // RU: Единственное место, где хук читает окружение процесса; правила получают снимок через `HookEnv.vars`.
  const env: HookEnv = {
    stderr: io.stderr,
    now: io.now ?? defaultNow,
    vars: { ...process.env },
  };
  try {
    const input = parseHookInput(await io.stdin());
    if (entry === "pre-tool-use") {
      const decision = await preToolUse(input, env);
      if (decision.kind === "deny") {
        io.stdout(denyDocument(decision.reason));
      } else if (decision.kind === "update") {
        io.stdout(updateDocument(decision.updatedInput));
      }
    } else if (entry === "session-start") {
      const context = await sessionStart(input, env);
      if (context !== null) {
        io.stdout(contextDocument(context));
      }
    } else {
      const decision =
        entry === "stop"
          ? await mainStop(input, env)
          : await subagentStop(input, env);
      if (decision.kind === "block") {
        io.stdout(blockDocument(decision.reason));
      }
    }
    return 0;
  } catch (error) {
    io.stderr(
      `aidlc-hook: ${entry}: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    return 1;
  }
}
