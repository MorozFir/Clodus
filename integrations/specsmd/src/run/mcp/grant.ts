import { userInfo } from "node:os";
import { execFileSync } from "node:child_process";
import { recordMcpGrant } from "../../hook/mcp-grant.js";
import { isWorkerRole } from "../../gate/loop/worker-role.js";

interface GrantResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

function developer(
  root: string,
  env: Readonly<Record<string, string | undefined>>,
): string {
  try {
    const name = execFileSync("git", ["config", "user.name"], {
      cwd: root,
      encoding: "utf8",
    }).trim();
    if (name !== "") return name;
  } catch {
    // EN: Falls back to the account name.
    // RU: Используется имя учетной записи.
  }
  return env["USER"] ?? userInfo().username;
}

// EN: `aidlc-run mcp grant --tool <name>`: allows one call of the named MCP tool in the main session for 15 minutes.
// EN: Refused (exit 3) under a worker role; the hook refuses it from an agent, so a human runs it with the `!` prefix.
// RU: `aidlc-run mcp grant --tool <name>`: разрешает один вызов указанного MCP-инструмента в основной сессии на 15 минут.
// RU: Под ролью рабочего отказ (код 3); хук отказывает агенту, поэтому человек запускает команду с префиксом `!`.
export function runMcpCommand(
  argv: readonly string[],
  io: {
    readonly root: string;
    readonly now: () => string;
    readonly env: Readonly<Record<string, string | undefined>>;
  },
): GrantResult {
  if (isWorkerRole(io.env)) {
    return {
      exitCode: 3,
      stdout: "",
      stderr:
        "error: aidlc-run mcp grant records a human decision and is refused under the worker role; escalate through the coordinator session (aidlc-run ask)\n",
    };
  }
  const [sub, flag, tool, ...extra] = argv;
  const named = flag?.startsWith("--tool=") === true;
  const name = named ? flag.slice("--tool=".length) : tool;
  const rest = named ? [tool, ...extra].filter((x) => x !== undefined) : extra;
  if (
    sub !== "grant" ||
    (flag !== "--tool" && !named) ||
    name === undefined ||
    name === "" ||
    rest.length > 0
  ) {
    return {
      exitCode: 2,
      stdout: "",
      stderr: "usage: aidlc-run mcp grant --tool <name>\n",
    };
  }
  if (!name.startsWith("mcp__")) {
    return {
      exitCode: 2,
      stdout: "",
      stderr: `error: ${name} is not an MCP tool name (mcp__<server>__<tool>)\n`,
    };
  }
  const grant = recordMcpGrant(
    io.root,
    name,
    developer(io.root, io.env),
    io.now(),
  );
  return {
    exitCode: 0,
    stdout: `granted one call of ${grant.tool} for 15 minutes\n`,
    stderr: "",
  };
}
