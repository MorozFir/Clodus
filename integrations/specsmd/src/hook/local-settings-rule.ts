// EN: Guard that keeps the personal model settings file out of git (design D2, D3). No subprocess is started: the
// EN: command line is parsed lexically and `.gitignore` is assumed to list the file.
// RU: Защита, не допускающая попадания файла персональных настроек моделей в git (дизайн D2, D3). Подпроцессы не
// RU: запускаются: командная строка разбирается лексически, предполагается, что `.gitignore` содержит файл.
import { posix } from "node:path";
import { globMatch } from "../shared/glob.js";
import { parseCommandLine } from "./shell.js";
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
const GLOB_CHARS = /[*?[\]]/;
const LOCAL_SEGMENTS = LOCAL_SETTINGS_PATH.split("/");

// EN: Long options of `git add` (without the leading dashes) and whether each takes a value. Git accepts any unambiguous
// EN: prefix of them; the guard resolves prefixes the same way and treats anything else as unrecognized.
// RU: Длинные опции `git add` (без ведущих дефисов) и признак того, что опция принимает значение. Git принимает любой
// RU: однозначный префикс; защита раскрывает префиксы так же, а все прочее считает нераспознанным.
const LONG_OPTIONS = new Map<string, boolean>([
  ["dry-run", false],
  ["verbose", false],
  ["interactive", false],
  ["patch", false],
  ["edit", false],
  ["force", false],
  ["update", false],
  ["renormalize", false],
  ["intent-to-add", false],
  ["all", false],
  ["no-all", false],
  ["ignore-removal", false],
  ["no-ignore-removal", false],
  ["refresh", false],
  ["ignore-errors", false],
  ["ignore-missing", false],
  ["sparse", false],
  ["chmod", true],
  ["pathspec-from-file", true],
  ["pathspec-file-nul", false],
  ["no-pathspec-file-nul", false],
  ["warn-embedded-repo", false],
  ["no-warn-embedded-repo", false],
]);
const SHORT_OPTIONS = new Set(["n", "v", "f", "i", "p", "e", "u", "A", "N"]);

interface AddInvocation {
  // EN: Directory the add runs in; `null` when it cannot be resolved.
  // RU: Каталог, в котором выполняется add; `null`, если его нельзя определить.
  readonly cwd: string | null;
  readonly force: boolean;
  readonly all: boolean;
  readonly fromFile: boolean;
  readonly paths: readonly string[];
}

const baseName = (word: string): string =>
  word.slice(word.lastIndexOf("/") + 1);

const resolveDirectory = (cwd: string, target: string): string =>
  target.startsWith("/") ? posix.normalize(target) : posix.join(cwd, target);

// EN: Resolves a long option (possibly abbreviated, possibly with `=value`) to its full name; `null` when it is unknown or
// EN: ambiguous.
// RU: Раскрывает длинную опцию (возможно сокращенную, возможно с `=значение`) до полного имени; `null`, если она неизвестна
// RU: или неоднозначна.
function resolveLong(word: string): { name: string; inline: boolean } | null {
  const body = word.slice(2);
  const eq = body.indexOf("=");
  const given = eq === -1 ? body : body.slice(0, eq);
  if (LONG_OPTIONS.has(given)) {
    return { name: given, inline: eq !== -1 };
  }
  const matches = [...LONG_OPTIONS.keys()].filter((name) =>
    name.startsWith(given),
  );
  const only = matches.length === 1 ? matches[0] : undefined;
  return given === "" || only === undefined
    ? null
    : { name: only, inline: eq !== -1 };
}

// EN: Parses `git [global options] add|stage [options] [--] paths`; `null` for any other command. An option the guard does
// EN: not recognize counts as both `--force` and `--all`.
// RU: Разбирает `git [глобальные опции] add|stage [опции] [--] пути`; `null` для любой другой команды. Нераспознанная
// RU: опция считается и `--force`, и `--all`.
function parseAdd(
  words: readonly string[],
  cwd: string | null,
): AddInvocation | null {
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
        const target = words[index + 1] ?? "";
        directory = target.startsWith("/")
          ? posix.normalize(target)
          : directory === null
            ? null
            : resolveDirectory(directory, target);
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
  let fromFile = false;
  const paths: string[] = [];
  let options = true;
  const rest = words.slice(index + 1);
  for (let at = 0; at < rest.length; at += 1) {
    const word = rest[at] ?? "";
    if (options && word === "--") {
      options = false;
    } else if (options && word.startsWith("--")) {
      const long = resolveLong(word);
      if (long === null) {
        force = true;
        all = true;
        continue;
      }
      const takesValue = LONG_OPTIONS.get(long.name) === true;
      if (takesValue && !long.inline) {
        at += 1;
      }
      force = force || long.name === "force";
      all = all || long.name === "all" || long.name === "no-ignore-removal";
      fromFile = fromFile || long.name === "pathspec-from-file";
    } else if (options && word.startsWith("-") && word !== "-") {
      for (const letter of word.slice(1)) {
        if (!SHORT_OPTIONS.has(letter)) {
          force = true;
          all = true;
        }
      }
      force = force || word.slice(1).includes("f");
      all = all || word.slice(1).includes("A");
    } else {
      paths.push(word);
    }
  }
  return { cwd: directory, force, all, fromFile, paths };
}

// EN: True when the lexical pathspec (relative to the root) names the file itself.
// RU: Истина, если лексический путь (относительно корня) называет сам файл.
function namesFile(rel: string): boolean {
  return rel === LOCAL_SETTINGS_PATH;
}

// EN: True when the literal path is the root or a parent directory of the file.
// RU: Истина, если буквальный путь - корень или родительский каталог файла.
function coversLiteral(rel: string): boolean {
  return rel === "" || LOCAL_SETTINGS_PATH.startsWith(`${rel}/`);
}

// EN: The path and each of its leading directories.
// RU: Путь и каждый из его ведущих каталогов.
function withParents(path: string): string[] {
  const parts = path.split("/");
  return parts.map((_part, at) => parts.slice(0, at + 1).join("/"));
}

// EN: Regular expression of a git pathspec pattern without the `glob` magic: `*` and `?` also cross `/`, `[...]` is a
// EN: class, `\` escapes.
// RU: Регулярное выражение шаблона git без магии `glob`: `*` и `?` пересекают и `/`, `[...]` - класс, `\` экранирует.
function wildcardToRegExp(pattern: string): RegExp {
  let source = "";
  for (let at = 0; at < pattern.length; at += 1) {
    const char = pattern.charAt(at);
    if (char === "\\" && at + 1 < pattern.length) {
      at += 1;
      source += pattern.charAt(at).replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&");
    } else if (char === "*") {
      source += ".*";
    } else if (char === "?") {
      source += ".";
    } else if (char === "[") {
      const close = pattern.indexOf("]", at + 2);
      if (close === -1) {
        source += "\\[";
      } else {
        const body = pattern.slice(at + 1, close);
        const negated = body.startsWith("!") || body.startsWith("^");
        const items = (negated ? body.slice(1) : body).replace(
          /[\\\]^]/g,
          "\\$&",
        );
        source += `[${negated ? "^" : ""}${items}]`;
        at = close;
      }
    } else {
      source += char.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&");
    }
  }
  return new RegExp(`^${source}$`, "s");
}

// EN: True when the pattern matches the file or one of its parent directories (git matches a directory pathspec to
// EN: everything below it). A pattern the matcher rejects counts as matching.
// RU: Истина, если шаблон подходит файлу или одному из его родительских каталогов (git сопоставляет шаблон каталога со
// RU: всем внутри него). Шаблон, отвергнутый сопоставителем, считается подходящим.
function patternCovers(pattern: string, glob: boolean): boolean {
  try {
    if (glob) {
      return withParents(LOCAL_SETTINGS_PATH).some((part) =>
        globMatch(pattern, part),
      );
    }
    const expression = wildcardToRegExp(pattern);
    return withParents(LOCAL_SETTINGS_PATH).some((part) =>
      expression.test(part),
    );
  } catch {
    return true;
  }
}

// EN: Candidate relative path of a pathspec when the directory is unknown: leading `..` segments are dropped. The result
// EN: could be the file (`names`) or a parent of it (`covers`). Globs cannot be told apart, so they count as covering.
// RU: Кандидат относительного пути, когда каталог неизвестен: ведущие `..` отбрасываются. Результат может быть файлом
// RU: (`names`) или его родителем (`covers`). Шаблоны не различить, поэтому они считаются охватывающими.
function unknownDirectoryHit(word: string, force: boolean): boolean {
  if (GLOB_CHARS.test(word)) {
    return force;
  }
  const segments = word
    .split("/")
    .filter((part) => part !== "" && part !== ".");
  while (segments[0] === "..") {
    segments.shift();
  }
  if (segments.includes("..")) {
    return force;
  }
  if (segments.length === 0) {
    return force;
  }
  const tail = LOCAL_SEGMENTS.slice(-segments.length).join("/");
  if (tail === segments.join("/")) {
    return true;
  }
  return (
    force &&
    LOCAL_SEGMENTS.some(
      (_part, at) =>
        LOCAL_SEGMENTS.slice(at, at + segments.length).join("/") ===
        segments.join("/"),
    )
  );
}

// EN: True when a root-relative path (literal or pattern) hits the file.
// RU: Истина, если путь относительно корня (буквальный или шаблон) затрагивает файл.
function relativeHit(
  rel: string,
  force: boolean,
  mode: "default" | "literal" | "glob",
): boolean {
  if (mode !== "literal" && GLOB_CHARS.test(rel)) {
    return force && patternCovers(rel, mode === "glob");
  }
  if (mode === "glob" && rel.includes("**")) {
    return force && patternCovers(rel, true);
  }
  return namesFile(rel) || (force && coversLiteral(rel));
}

// EN: Evaluates one pathspec word: magic, then a plain path or pattern relative to the directory of the add.
// RU: Проверяет одно слово-путь: сначала магия, затем обычный путь или шаблон относительно каталога add.
function pathHits(
  word: string,
  directory: string | null,
  force: boolean,
  ctx: LocalSettingsContext,
): boolean {
  let text = word;
  let mode: "default" | "literal" | "glob" = "default";
  let top = false;
  if (word.startsWith(":")) {
    let flags: string[] = [];
    if (word.startsWith(":(")) {
      const close = word.indexOf(")");
      if (close === -1) {
        return force;
      }
      flags = word
        .slice(2, close)
        .split(",")
        .map((flag) => flag.trim());
      text = word.slice(close + 1);
    } else {
      let at = 1;
      while ("/!^".includes(word.charAt(at)) && at < word.length) {
        flags.push(word.charAt(at) === "/" ? "top" : "exclude");
        at += 1;
      }
      if (word.charAt(at) === ":") {
        at += 1;
      }
      text = word.slice(at);
    }
    for (const flag of flags) {
      if (flag === "top") {
        top = true;
      } else if (flag === "literal") {
        mode = "literal";
      } else if (flag === "glob") {
        mode = "glob";
      } else if (flag === "exclude") {
        return false;
      } else if (flag !== "") {
        return force;
      }
    }
  }
  if (top) {
    const rel = posix.normalize(text === "" ? "." : text);
    return relativeHit(rel === "." ? "" : rel, force, mode);
  }
  if (directory === null) {
    return text.startsWith("/")
      ? absoluteHit(text, force, mode, ctx)
      : unknownDirectoryHit(text, force);
  }
  return absoluteHit(text, force, mode, ctx, directory);
}

function absoluteHit(
  text: string,
  force: boolean,
  mode: "default" | "literal" | "glob",
  ctx: LocalSettingsContext,
  directory: string = ctx.root,
): boolean {
  const rel = relativeToRoot(ctx.root, directory, text);
  return rel !== null && relativeHit(rel, force, mode);
}

function evaluate(
  invocation: AddInvocation,
  ctx: LocalSettingsContext,
): boolean {
  if (invocation.force && (invocation.all || invocation.fromFile)) {
    return true;
  }
  return invocation.paths.some((path) =>
    pathHits(path, invocation.cwd, invocation.force, ctx),
  );
}

// EN: A `cd` target whose value is known before the shell runs: no expansion, no `~`, no `-`, no glob.
// RU: Цель `cd`, значение которой известно до запуска оболочки: без подстановок, без `~`, без `-`, без шаблонов.
const isStaticTarget = (target: string): boolean =>
  !/^(?:-$|~|\+[0-9])/.test(target) && !/[$`*?[\]{}\\]/.test(target);

// EN: Directory after `cd` or `pushd` with exactly one static target and no options; every other form, and `popd`, make
// EN: it unknown (`null`).
// RU: Каталог после `cd` или `pushd` ровно с одной статической целью и без опций; любая другая форма и `popd` делают его
// RU: неизвестным (`null`).
function nextDirectory(
  cwd: string | null,
  words: readonly string[],
): string | null {
  const target = words[1];
  if (
    words[0] === "popd" ||
    words.length !== 2 ||
    target === undefined ||
    target.startsWith("-") ||
    !isStaticTarget(target)
  ) {
    return null;
  }
  if (target.startsWith("/")) {
    return posix.normalize(target);
  }
  return cwd === null ? null : posix.join(cwd, target);
}

/**
 * EN: Denies `git add` / `git stage` that names the file, and forced adds whose pathspec could cover it; allows the rest.
 * EN: A `cd` inside a subshell, pipeline element or background list does not outlive it; an unresolvable directory is
 * EN: unknown and a forced add that could cover the file from it is denied.
 * RU: Запрещает `git add` / `git stage`, называющие файл, и принудительные добавления, путь которых может его охватывать;
 * RU: остальное разрешает. `cd` внутри подоболочки, элемента конвейера или фонового списка не переживает ее; не
 * RU: определяемый каталог считается неизвестным, и принудительное добавление, способное охватить файл, запрещается.
 */
export function checkLocalSettingsAdd(
  command: string,
  ctx: LocalSettingsContext,
): Decision {
  let cwd: string | null = ctx.cwd;
  const scopes: { id: number; saved: string | null }[] = [];
  for (const simple of parseCommandLine(command).commands) {
    const wanted = simple.frames ?? [];
    for (;;) {
      const top = scopes[scopes.length - 1];
      if (top === undefined || wanted.includes(top.id)) {
        break;
      }
      cwd = top.saved;
      scopes.pop();
    }
    for (const id of wanted) {
      if (!scopes.some((scope) => scope.id === id)) {
        scopes.push({ id, saved: cwd });
      }
    }
    const first = simple.words[0];
    if (first === "cd" || first === "pushd" || first === "popd") {
      cwd = nextDirectory(cwd, simple.words);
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
