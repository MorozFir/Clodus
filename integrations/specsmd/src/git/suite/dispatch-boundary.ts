import { RefusalError } from "../errors.js";
import { gitText } from "../worktree/git-run.js";
import type { GitRun } from "../worktree/types.js";

// EN: Compare tracked make definitions and package scripts; transitive programs remain reviewed inputs.
// RU: Сравнивает отслеживаемые определения make и scripts пакетов; транзитивные программы остаются проверенными входами.
export async function assertDispatchUnchanged(
  run: GitRun,
  cwd: string,
  before: string,
  after: string,
): Promise<void> {
  const definitions = async (commit: string): Promise<Map<string, string>> => {
    const listed = await gitText(
      run,
      cwd,
      ["ls-tree", "-r", "-z", "--full-tree", commit],
      `list suite dispatch definitions of ${commit}`,
    );
    const entries = new Map<string, string>();
    for (const entry of listed.split("\0")) {
      const match = /^(\d+) \w+ ([a-f0-9]+)\t([\s\S]+)$/.exec(entry);
      if (match === null) continue;
      const path = match[3] ?? "";
      const name = path.split("/").at(-1);
      if (
        !["Makefile", "makefile", "GNUmakefile", "package.json"].includes(
          name ?? "",
        )
      )
        continue;
      if (match[1] !== "100644" && match[1] !== "100755") {
        throw new RefusalError(
          `read suite dispatch definition ${path} of ${commit}: expected a regular tracked file`,
        );
      }
      const text = await gitText(
        run,
        cwd,
        ["cat-file", "blob", `${commit}:${path}`],
        `read suite dispatch definition ${path} of ${commit}`,
      );
      if (name !== "package.json") {
        entries.set(path, `${match[1]}:${match[2] ?? ""}`);
        continue;
      }
      try {
        const parsed: unknown = JSON.parse(text);
        if (
          parsed === null ||
          typeof parsed !== "object" ||
          Array.isArray(parsed)
        )
          throw new Error("expected a package object");
        const scripts = (parsed as Record<string, unknown>)["scripts"];
        if (
          scripts !== undefined &&
          (scripts === null ||
            typeof scripts !== "object" ||
            Array.isArray(scripts) ||
            Object.values(scripts).some((value) => typeof value !== "string"))
        )
          throw new Error("scripts must be a mapping of strings");
        entries.set(
          path,
          JSON.stringify(
            Object.entries((scripts ?? {}) as Record<string, string>).sort(
              ([a], [b]) => a.localeCompare(b),
            ),
          ),
        );
      } catch (error) {
        throw new RefusalError(
          `parse suite dispatch definition ${path} of ${commit}: ${(error as Error).message}`,
          { cause: error },
        );
      }
    }
    return entries;
  };
  const original = await definitions(before);
  const merged = await definitions(after);
  const changed = [...new Set([...original.keys(), ...merged.keys()])].filter(
    (path) => original.get(path) !== merged.get(path),
  );
  if (changed.length > 0) {
    throw new RefusalError(
      `suite dispatch definitions changed from ${before} to ${after}: ${changed.join(", ")}; review these definitions before integration; no suite command ran`,
    );
  }
}
