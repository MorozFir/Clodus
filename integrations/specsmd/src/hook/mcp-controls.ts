import { lstatSync, readlinkSync } from "node:fs";
import { dirname, isAbsolute, resolve, sep } from "node:path";
import { ALLOW, deny, type Decision } from "./types.js";

const CONTROLS = [
  "memory-bank/mcp-policy.yaml",
  ".clodus/mcp-grants.json",
  ".claude/settings.json",
  ".codex/hooks.json",
  ".codex/config.toml",
];

// EN: Resolve existing links without hiding lookup errors or cycles; missing tails stay lexical.
// RU: Разрешаем существующие ссылки, не скрывая ошибки поиска и циклы; отсутствующие хвосты остаются лексическими.
export function canonicalPath(path: string): string {
  const pending = path.split("/").reverse();
  let current = "/";
  let links = 0;
  while (pending.length > 0) {
    const segment = pending.pop() ?? "";
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      current = dirname(current);
      continue;
    }
    const next = `${current}/${segment}`;
    let linked: boolean;
    try {
      linked = lstatSync(next).isSymbolicLink();
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "ENOENT" && code !== "ENOTDIR") throw error;
      current = next;
      continue;
    }
    if (!linked) {
      current = next;
      continue;
    }
    links += 1;
    if (links > 40) throw new Error("control path symlink limit exceeded");
    const target = readlinkSync(next);
    if (isAbsolute(target)) current = "/";
    pending.push(...target.split("/").reverse());
  }
  return resolve(current);
}

// EN: Protect named controls, their resolved targets and every containing directory, regardless of ownership or phase.
// RU: Защищаем имена файлов управления, их разрешенные цели и все родительские каталоги независимо от владельца и фазы.
export function checkMcpControl(
  root: string,
  cwd: string,
  target: string,
): Decision {
  try {
    const absolute = isAbsolute(target) ? target : `${cwd}/${target}`;
    const paths = [resolve(absolute), canonicalPath(absolute)];
    for (const control of CONTROLS) {
      const named = `${root}/${control}`;
      for (const protectedPath of [resolve(named), canonicalPath(named)]) {
        if (
          paths.some(
            (path) =>
              protectedPath === path ||
              protectedPath.startsWith(path.endsWith(sep) ? path : path + sep),
          )
        ) {
          return deny(
            `${control}: control writes and ancestor replacement are denied; maintain this file outside the tool API`,
          );
        }
      }
    }
    return ALLOW;
  } catch (error) {
    return deny(
      `cannot resolve protected control paths: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
