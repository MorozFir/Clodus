// EN: Guard of check configuration for worker-marked calls, with or without a permission profile: a native write and a
// EN: Bash output redirect or `tee` operand may change such a file only when `owned_paths` of the bolt covers it. Other
// EN: ways of writing from Bash are not detected here; `aidlc-git integrate` refuses the resulting change.
// RU: Защита конфигурации проверок для вызовов с маркером рабочего, с профилем разрешений и без него: нативная запись,
// RU: перенаправление вывода Bash или операнд `tee` могут менять такой файл, только если его покрывают `owned_paths`
// RU: болта. Другие способы записи из Bash здесь не обнаруживаются; получившееся изменение отклоняет
// RU: `aidlc-git integrate`.
import { existsSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { readFrontmatter } from "../shared/frontmatter.js";
import { discoverActive } from "./active.js";
import { nextDirectory } from "./bash-rules.js";
import {
  isCheckConfigPath,
  uncoveredCheckConfigs,
} from "./path-rules-config.js";
import { parseCommandLine, type SimpleCommand } from "./shell.js";
import { WRITE_TOOLS, deny, type Decision, type HookInput } from "./types.js";
import { resolveReal } from "./worktree.js";

export interface ConfigGuardContext {
  // EN: Bolt of the call and the work tree that records it; `null` when the call is not bound to one.
  // RU: Болт вызова и рабочее дерево, где он записан; `null`, если вызов к ним не привязан.
  readonly bolt: string | null;
  readonly boltRoot: string | null;
  // EN: Absolute path a shell writes for a target word, or the problem that hides it.
  // RU: Абсолютный путь, в который оболочка пишет для слова-цели, либо проблема, скрывающая его.
  readonly resolveTarget: (
    word: string,
    directory: string | null,
  ) => string | { readonly problem: string };
  readonly warn: (text: string) => void;
}

const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DIRECTORY_WORDS = new Set(["cd", "pushd", "popd"]);
const OUTPUT_REDIRECT = /^(?:[0-9]*>>?|[0-9]*>\||&>>?|[0-9]*<>|[0-9]*>&)$/;
const DESCRIPTOR = /^(?:[0-9]+-?|-)$/;
// EN: Words that may precede `tee` and still run it. RU: Слова, которые могут стоять перед `tee`, не отменяя запуска.
const WRAPPERS = new Set([
  "sudo",
  "env",
  "command",
  "exec",
  "nice",
  "nohup",
  "stdbuf",
  "timeout",
  "time",
]);

const baseName = (word: string): string =>
  word.slice(word.lastIndexOf("/") + 1);

function teeOperands(words: readonly string[]): readonly string[] {
  let at = 0;
  if (WRAPPERS.has(baseName(words[0] ?? ""))) {
    at = words.findIndex((word) => baseName(word) === "tee");
  }
  if (at === -1 || baseName(words[at] ?? "") !== "tee") {
    return [];
  }
  const args = words.slice(at + 1);
  const end = args.indexOf("--");
  const isOperand = (word: string): boolean => !word.startsWith("-");
  return end === -1
    ? args.filter(isOperand)
    : [...args.slice(0, end).filter(isOperand), ...args.slice(end + 1)];
}

function writtenWords(command: SimpleCommand): string[] {
  const redirected = command.redirects
    .filter(
      (redirect) =>
        OUTPUT_REDIRECT.test(redirect.op) &&
        !(redirect.op.endsWith(">&") && DESCRIPTOR.test(redirect.target)),
    )
    .map((redirect) => redirect.target);
  return [...redirected, ...teeOperands(command.words)];
}

// EN: Nearest ancestor of the path that holds `.git`: the work tree the file belongs to.
// RU: Ближайший предок пути с `.git`: рабочее дерево, которому принадлежит файл.
function workTreeOf(path: string): string | null {
  for (let current = dirname(path); ; current = dirname(current)) {
    if (existsSync(join(current, ".git"))) {
      return current;
    }
    if (dirname(current) === current) {
      return null;
    }
  }
}

// EN: `owned_paths` of a bolt record; a record that cannot be read owns nothing, so the write is denied.
// RU: `owned_paths` записи болта; запись, которую нельзя прочитать, не владеет ничем, поэтому запись файла запрещается.
async function ownedBy(
  root: string,
  bolt: string,
  warn: (text: string) => void,
): Promise<string[]> {
  if (!KEBAB.test(bolt)) {
    return [];
  }
  const file = join(root, "memory-bank", "bolts", bolt, "bolt.md");
  try {
    const owned = (await readFrontmatter(file)).get("owned_paths");
    return Array.isArray(owned)
      ? owned.filter((entry): entry is string => typeof entry === "string")
      : [];
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    warn(
      `aidlc-hook: owned_paths of bolt ${bolt} cannot be read from ${file}: ${message}\n`,
    );
    return [];
  }
}

// EN: Problem of a write of the absolute `path`, checked under its own name and under the file its links lead to.
// RU: Проблема записи абсолютного пути `path`; проверяется под собственным именем и под файлом, куда ведут ссылки.
async function pathProblem(
  path: string,
  context: ConfigGuardContext,
): Promise<string | null> {
  const lexical = resolve(path);
  for (const form of new Set([lexical, resolveReal(lexical)])) {
    if (!isCheckConfigPath(form.split(sep).join("/"))) {
      continue;
    }
    const tree = workTreeOf(form);
    if (tree === null) {
      continue;
    }
    const rel = relative(tree, form).split(sep).join("/");
    const root = context.boltRoot ?? tree;
    const bolts =
      context.bolt === null
        ? discoverActive(tree, context.warn).map((view) => view.bolt)
        : [context.bolt];
    const owned: string[] = [];
    for (const bolt of bolts) {
      owned.push(...(await ownedBy(root, bolt, context.warn)));
    }
    if (uncoveredCheckConfigs([rel], owned).length > 0) {
      const holder =
        bolts.length === 0
          ? "no bolt can be determined for the call"
          : `owned_paths of ${bolts.join(", ")} does not cover it`;
      return `${rel} is check configuration (linter or type-check settings) and ${holder}`;
    }
  }
  return null;
}

async function bashProblem(
  command: string,
  cwd: string,
  context: ConfigGuardContext,
): Promise<string | null> {
  const parsed = parseCommandLine(command);
  if (parsed.unparsable) {
    const named = command.split(/[\s"'`<>|;&()=]+/).find(isCheckConfigPath);
    return named === undefined
      ? null
      : `the command cannot be parsed and names the check configuration ${named}`;
  }
  // EN: Current directory per subshell scope; a `cd` inside a scope does not outlive it.
  // RU: Текущий каталог по областям подоболочек; `cd` внутри области не переживает ее.
  const directories = new Map<string, string | null>([["", cwd]]);
  for (const simple of parsed.commands) {
    const frames = simple.frames ?? [];
    let depth = frames.length;
    while (depth > 0 && !directories.has(frames.slice(0, depth).join("."))) {
      depth -= 1;
    }
    const directory = directories.get(frames.slice(0, depth).join(".")) ?? null;
    for (const word of writtenWords(simple)) {
      const target = context.resolveTarget(word, directory);
      if (typeof target !== "string") {
        if (isCheckConfigPath(word)) {
          return `${word} is check configuration and ${target.problem}`;
        }
        continue;
      }
      const problem = await pathProblem(target, context);
      if (problem !== null) {
        return problem;
      }
    }
    if (DIRECTORY_WORDS.has(simple.words[0] ?? "")) {
      directories.set(frames.join("."), nextDirectory(directory, simple.words));
    }
  }
  return null;
}

/**
 * EN: Deny of a worker-marked Bash or write call that targets check configuration outside `owned_paths`, else `null`.
 * RU: Запрет вызова Bash или записи с маркером рабочего, направленного на конфигурацию проверок вне `owned_paths`,
 * RU: иначе `null`.
 */
export async function checkConfigWrite(
  input: HookInput,
  context: ConfigGuardContext,
): Promise<Decision | null> {
  const cwd = input.cwd ?? process.cwd();
  let problem: string | null = null;
  const command = input.toolInput["command"];
  if (input.toolName === "Bash") {
    if (typeof command === "string") {
      problem = await bashProblem(command, cwd, context);
    }
  } else if (WRITE_TOOLS.includes(input.toolName ?? "")) {
    const path =
      input.toolInput["file_path"] ?? input.toolInput["notebook_path"];
    if (typeof path === "string" && path !== "") {
      problem = await pathProblem(resolve(cwd, path), context);
    }
  }
  return problem === null
    ? null
    : deny(
        `${problem}; do not retry or work around it; escalate through the coordinator (aidlc-run ask)`,
      );
}
