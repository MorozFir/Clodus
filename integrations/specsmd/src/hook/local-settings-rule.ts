// EN: Guard that keeps the personal model settings file out of git (design D2, D3). No subprocess is started: the
// EN: command line is parsed lexically and `.gitignore` is assumed to list the file.
// RU: Защита, не допускающая попадания файла персональных настроек моделей в git (дизайн D2, D3). Подпроцессы не
// RU: запускаются: командная строка разбирается лексически, предполагается, что `.gitignore` содержит файл.
import { posix } from "node:path";
import { globMatch } from "../shared/glob.js";
import { parseCommandLine, type SimpleCommand } from "./shell.js";
import { ALLOW, deny, type Decision } from "./types.js";
import { relativeToRoot } from "./worktree.js";

export const LOCAL_SETTINGS_PATH = "memory-bank/model-selection.local.yaml";

export interface LocalSettingsContext {
  readonly root: string;
  readonly cwd: string;
}

// EN: Git global options that take a separate value argument.
// RU: Глобальные опции git, принимающие отдельный аргумент-значение.
const GLOBAL_WITH_VALUE = new Set([
  "-C",
  "-c",
  "--git-dir",
  "--work-tree",
  "--namespace",
  "--super-prefix",
  "--config-env",
  "--exec-path",
]);
const ADD_COMMANDS = new Set(["add", "stage"]);
const GLOB_CHARS = /[*?[\]{}]/;

interface AddInvocation {
  readonly cwd: string;
  readonly force: boolean;
  readonly all: boolean;
  readonly paths: readonly string[];
}

const baseName = (word: string): string =>
  word.slice(word.lastIndexOf("/") + 1);

const resolveDirectory = (cwd: string, target: string): string =>
  target.startsWith("/") ? posix.normalize(target) : posix.join(cwd, target);

// EN: Parses `git [global options] add|stage [options] [--] paths`; `null` for any other command.
// RU: Разбирает `git [глобальные опции] add|stage [опции] [--] пути`; `null` для любой другой команды.
function parseAdd(words: readonly string[], cwd: string): AddInvocation | null {
  if (baseName(words[0] ?? "") !== "git") {
    return null;
  }
  let directory = cwd;
  let index = 1;
  while (index < words.length) {
    const word = words[index] ?? "";
    if (!word.startsWith("-") || word === "-") {
      break;
    }
    if (GLOBAL_WITH_VALUE.has(word)) {
      if (word === "-C") {
        directory = resolveDirectory(directory, words[index + 1] ?? "");
      }
      index += 2;
    } else {
      index += 1;
    }
  }
  if (!ADD_COMMANDS.has(words[index] ?? "")) {
    return null;
  }
  let force = false;
  let all = false;
  const paths: string[] = [];
  let options = true;
  for (const word of words.slice(index + 1)) {
    if (options && word === "--") {
      options = false;
    } else if (options && word.startsWith("--")) {
      force = force || word === "--force";
      all = all || word === "--all";
    } else if (options && word.startsWith("-") && word !== "-") {
      force = force || word.slice(1).includes("f");
      all = all || word.slice(1).includes("A");
    } else {
      paths.push(word);
    }
  }
  return { cwd: directory, force, all, paths };
}

// EN: True when the lexical pathspec (relative to the root) names the file itself.
// RU: Истина, если лексический путь (относительно корня) называет сам файл.
function namesFile(rel: string): boolean {
  return rel === LOCAL_SETTINGS_PATH;
}

// EN: True when the pathspec covers the file: the root, a parent directory or a matching glob.
// RU: Истина, если путь охватывает файл: корень, родительский каталог или подходящий шаблон.
function coversFile(rel: string): boolean {
  if (rel === "" || LOCAL_SETTINGS_PATH.startsWith(`${rel}/`)) {
    return true;
  }
  if (!GLOB_CHARS.test(rel)) {
    return false;
  }
  try {
    return globMatch(rel, LOCAL_SETTINGS_PATH);
  } catch {
    return false;
  }
}

function evaluate(
  invocation: AddInvocation,
  ctx: LocalSettingsContext,
): boolean {
  if (invocation.force && invocation.all) {
    return true;
  }
  for (const path of invocation.paths) {
    const rel = relativeToRoot(ctx.root, invocation.cwd, path);
    if (rel === null) {
      continue;
    }
    if (namesFile(rel) || (invocation.force && coversFile(rel))) {
      return true;
    }
  }
  return false;
}

function nextDirectory(cwd: string, simple: SimpleCommand): string {
  const target = simple.words[1];
  return simple.words.length === 2 && target !== undefined && target !== "-"
    ? resolveDirectory(cwd, target)
    : cwd;
}

/**
 * EN: Denies `git add` / `git stage` that names the file, and forced adds whose pathspec covers it; allows the rest.
 * RU: Запрещает `git add` / `git stage`, называющие файл, и принудительные добавления с охватывающим путем; остальное разрешает.
 */
export function checkLocalSettingsAdd(
  command: string,
  ctx: LocalSettingsContext,
): Decision {
  let cwd = ctx.cwd;
  for (const simple of parseCommandLine(command).commands) {
    if (simple.words[0] === "cd") {
      cwd = nextDirectory(cwd, simple);
      continue;
    }
    const invocation = parseAdd(simple.words, cwd);
    if (invocation !== null && evaluate(invocation, ctx)) {
      return deny(
        `${LOCAL_SETTINGS_PATH} holds personal settings and must stay out of git; it is listed in .gitignore, do not add it`,
      );
    }
  }
  return ALLOW;
}
