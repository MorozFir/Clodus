#!/usr/bin/env node
import { runHook } from "../hook/hook-cli.js";

// EN: Entry point of `aidlc-hook`: the hook protocol passes one JSON object on stdin; the dispatcher is `src/hook/hook-cli.ts`.
// RU: Точка входа `aidlc-hook`: протокол хуков передает один JSON-объект на stdin; диспетчер находится в `src/hook/hook-cli.ts`.
async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

process.exitCode = await runHook(process.argv.slice(2), {
  stdin: readStdin,
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
});
