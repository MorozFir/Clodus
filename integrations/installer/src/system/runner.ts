// EN: Real runner: child processes through `spawn`, lookup in PATH, download through `fetch`.
// RU: Реальный исполнитель: дочерние процессы через `spawn`, поиск в PATH, загрузка через `fetch`.
import { spawn } from "node:child_process";
import { accessSync, constants } from "node:fs";
import { delimiter, join } from "node:path";
import type { RunResult, Runner } from "./types.js";

/**
 * EN: Creates the runner that touches the real system.
 * RU: Создает исполнитель, работающий с реальной системой.
 */
export function createRealRunner(
  env: Readonly<Record<string, string | undefined>> = process.env,
): Runner {
  return {
    which(command) {
      for (const dir of (env["PATH"] ?? "").split(delimiter)) {
        if (dir === "") {
          continue;
        }
        const candidate = join(dir, command);
        try {
          accessSync(candidate, constants.X_OK);
          return Promise.resolve(candidate);
        } catch {
          // EN: Not here, try the next directory.
          // RU: Здесь нет, пробуем следующий каталог.
        }
      }
      return Promise.resolve(undefined);
    },
    run(command, args, options) {
      return new Promise<RunResult>((resolve) => {
        const child = spawn(command, [...args], {
          cwd: options?.cwd,
          env: { ...env, ...options?.env },
          stdio: ["ignore", "pipe", "pipe"],
        });
        let stdout = "";
        let stderr = "";
        child.stdout.on("data", (chunk: Buffer) => {
          stdout += chunk.toString();
        });
        child.stderr.on("data", (chunk: Buffer) => {
          stderr += chunk.toString();
        });
        child.on("error", (error) => {
          resolve({ status: 127, stdout, stderr: stderr + String(error) });
        });
        child.on("close", (code) => {
          resolve({ status: code ?? 1, stdout, stderr });
        });
      });
    },
    async download(url) {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`download of ${url} failed: HTTP ${String(response.status)}`);
      }
      return Buffer.from(await response.arrayBuffer());
    },
  };
}
