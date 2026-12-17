#!/usr/bin/env node
import { runGitHook } from "../hook/git-hook.js";
import { runHook } from "../hook/hook-cli.js";

// EN: Entry point of `aidlc-hook`: the hook protocol passes one JSON object on stdin; the dispatcher is `src/hook/hook-cli.ts`.
// EN: The entry `git-hook <name>` serves the repository git hooks and bypasses the JSON protocol.
// RU: Точка входа `aidlc-hook`: протокол хуков передает один JSON-объект на stdin; диспетчер находится в `src/hook/hook-cli.ts`.
// RU: Вход `git-hook <name>` обслуживает хуки git репозитория и обходит протокол JSON.
async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

const argv = process.argv.slice(2);

if (argv[0] === "git-hook") {
  process.exitCode = await runGitHook(argv[1] ?? "", argv.slice(2), {
    cwd: process.cwd(),
    env: process.env,
    stdin: readStdin,
    stderr: (text) => process.stderr.write(text),
  });
} else {
  process.exitCode = await runHook(argv, {
    stdin: readStdin,
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
  });
}
