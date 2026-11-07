import { createHash } from "node:crypto";
import { lstat, readlink, realpath, stat } from "node:fs/promises";
import { relative, resolve, sep } from "node:path";
import { gitRaw, gitText } from "../worktree/git-run.js";
import type { GitRun } from "../worktree/types.js";

// EN: Inspect content independently of index flags and include ignored untracked files.
// RU: Проверяет содержимое независимо от флагов индекса и включает игнорируемые неотслеживаемые файлы.
export async function hiddenContentChanges(
  run: GitRun,
  cwd: string,
  commit: string,
  trustedIgnored: readonly string[] = [],
): Promise<string[]> {
  const ignored = await gitRaw(
    run,
    cwd,
    ["ls-files", "--others", "--ignored", "--exclude-standard", "-z"],
    `list ignored content of ${cwd}`,
  );
  const changed = new Set<string>();
  const canonicalRoot = await realpath(cwd);
  for (const path of ignored.split("\0").filter(Boolean)) {
    let trusted = false;
    try {
      const canonical = await realpath(resolve(cwd, path));
      const local = relative(canonicalRoot, canonical);
      const contained =
        local !== "" &&
        local !== ".." &&
        !local.startsWith(`..${sep}`) &&
        !local.split(sep).some((segment) => segment.toLowerCase() === ".git");
      if (contained) {
        for (const entry of trustedIgnored) {
          if (!entry.endsWith("/")) trusted ||= path === entry;
          else if (
            path.startsWith(entry) ||
            (path === entry.slice(0, -1) &&
              (await stat(canonical)).isDirectory())
          )
            trusted = true;
        }
      }
    } catch {
      trusted = false;
    }
    if (!trusted) changed.add(path);
  }
  const listed = await gitRaw(
    run,
    cwd,
    ["ls-tree", "-r", "-z", commit],
    `list committed content of ${commit}`,
  );
  const format = await gitText(
    run,
    cwd,
    ["rev-parse", "--show-object-format"],
    "read repository object format",
  );
  for (const entry of listed.split("\0")) {
    const match = /^(\d+) \w+ ([a-f0-9]+)\t([\s\S]+)$/.exec(entry);
    if (match === null || match[1] === "160000") continue;
    const path = match[3] ?? "";
    try {
      const info = await lstat(resolve(cwd, path));
      let hash: string;
      if (match[1] === "120000" && info.isSymbolicLink()) {
        const value = Buffer.from(await readlink(resolve(cwd, path)));
        hash = createHash(format === "sha256" ? "sha256" : "sha1")
          .update(`blob ${String(value.length)}\0`)
          .update(value)
          .digest("hex");
      } else if (info.isFile() && match[1] !== "120000") {
        hash = await gitText(
          run,
          cwd,
          ["hash-object", `--path=${path}`, "--", path],
          `hash worktree content ${path}`,
        );
      } else {
        changed.add(path);
        continue;
      }
      if (
        hash !== match[2] ||
        (info.isFile() &&
          ((info.mode & 0o100) !== 0) !== (match[1] === "100755"))
      )
        changed.add(path);
    } catch {
      changed.add(path);
    }
  }
  return [...changed];
}
