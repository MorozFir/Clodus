import {
  appendFileSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";

// EN: Git-ignored state of one-shot MCP grants and the git-ignored event log, relative to the repository root.
// RU: Игнорируемое git состояние одноразовых MCP-разрешений и игнорируемый журнал событий относительно корня репозитория.
export const MCP_GRANT_PATH = ".clodus/mcp-grants.json";
export const MCP_GRANT_LOG_PATH = ".clodus/audit.log";

// EN: A grant is valid for 15 minutes.
// RU: Разрешение действует 15 минут.
export const MCP_GRANT_TTL_MS = 15 * 60 * 1000;

export interface McpGrant {
  readonly tool: string;
  readonly developer: string;
  readonly granted_at: string;
}

// EN: The command a developer runs from the terminal to allow one call of `tool`.
// RU: Команда, которую разработчик запускает в терминале, чтобы разрешить один вызов `tool`.
export function grantCommand(tool: string): string {
  const word = /^[A-Za-z0-9_.:@/-]+$/.test(tool)
    ? tool
    : `'${tool.replaceAll("'", "'\\''")}'`;
  return `aidlc-run mcp grant --tool ${word}`;
}

function readGrants(root: string): McpGrant[] {
  let text: string;
  try {
    text = readFileSync(join(root, MCP_GRANT_PATH), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const value: unknown = JSON.parse(text);
  if (!Array.isArray(value)) throw new Error(`${MCP_GRANT_PATH} is malformed`);
  return value.filter(
    (item): item is McpGrant =>
      typeof item === "object" &&
      item !== null &&
      typeof (item as McpGrant).tool === "string" &&
      typeof (item as McpGrant).developer === "string" &&
      Number.isFinite(Date.parse((item as McpGrant).granted_at)),
  );
}

function writeGrants(root: string, grants: readonly McpGrant[]): void {
  const path = join(root, MCP_GRANT_PATH);
  mkdirSync(dirname(path), { recursive: true });
  const temp = `${path}.${String(process.pid)}.tmp`;
  writeFileSync(temp, `${JSON.stringify(grants)}\n`);
  renameSync(temp, path);
}

function logEvent(
  root: string,
  event: "mcp-grant" | "mcp-grant-use",
  grant: McpGrant,
  time: string,
): void {
  const path = join(root, MCP_GRANT_LOG_PATH);
  mkdirSync(dirname(path), { recursive: true });
  appendFileSync(
    path,
    `${JSON.stringify({ event, tool: grant.tool, developer: grant.developer, time })}\n`,
  );
}

// EN: Records one grant and appends the event; the same tool granted again replaces the earlier grant.
// RU: Записывает одно разрешение и добавляет событие; повторное разрешение того же инструмента заменяет прежнее.
export function recordMcpGrant(
  root: string,
  tool: string,
  developer: string,
  now: string,
): McpGrant {
  const grant: McpGrant = { tool, developer, granted_at: now };
  const live = readGrants(root).filter(
    (item) =>
      item.tool !== tool &&
      Date.parse(now) - Date.parse(item.granted_at) <= MCP_GRANT_TTL_MS,
  );
  writeGrants(root, [...live, grant]);
  logEvent(root, "mcp-grant", grant, now);
  return grant;
}

// EN: Consumes a live grant of `tool`; true when one existed. The state file is claimed by an atomic rename, so two
// EN: concurrent calls cannot both consume the same grant. Expired grants are dropped.
// RU: Потребляет действующее разрешение `tool`; true, если оно было. Файл состояния захватывается атомарным
// RU: переименованием, поэтому два одновременных вызова не потребят одно разрешение. Просроченные удаляются.
export function consumeMcpGrant(
  root: string,
  tool: string,
  now: string,
): boolean {
  const path = join(root, MCP_GRANT_PATH);
  const claimed = `${path}.${String(process.pid)}.claim`;
  try {
    renameSync(path, claimed);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
  try {
    const text = readFileSync(claimed, "utf8");
    const value: unknown = JSON.parse(text);
    if (!Array.isArray(value)) throw new Error("malformed");
    const all = value as McpGrant[];
    const live = all.filter(
      (item) =>
        typeof item.tool === "string" &&
        Date.parse(now) - Date.parse(item.granted_at) <= MCP_GRANT_TTL_MS,
    );
    const used = live.find((item) => item.tool === tool);
    const rest = live.filter((item) => item !== used);
    if (rest.length > 0) writeGrants(root, rest);
    if (used === undefined) return false;
    logEvent(root, "mcp-grant-use", used, now);
    return true;
  } catch {
    // EN: An unreadable state grants nothing and is discarded.
    // RU: Нечитаемое состояние ничего не разрешает и отбрасывается.
    return false;
  } finally {
    rmSync(claimed, { force: true });
  }
}
