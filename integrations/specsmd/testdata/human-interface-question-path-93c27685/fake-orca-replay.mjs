#!/usr/bin/env node
// EN: Replay-checking fake Orca command line for tests: the behaviour of `fake-orca.mjs` plus the mutation receipt of
// EN: Orca 1.4.230. The first `orchestration ask --retry-request <uuid>` stores the sha256 of its canonical call
// EN: parameters (`--question`, `--timeout-ms`) in `<scenario>.receipts.json`. A replay under the same key with equal
// EN: parameters is answered by the scenario rule; a replay with different parameters is recorded in FAKE_ORCA_LOG and
// EN: rejected with exit 1 and `{"ok":false,"error":{"code":"request_mismatch",...}}` before any scenario rule applies.
// RU: Поддельная командная строка Orca с проверкой повторов для тестов: поведение `fake-orca.mjs` плюс квитанция
// RU: изменения Orca 1.4.230. Первый `orchestration ask --retry-request <uuid>` сохраняет sha256 канонических параметров
// RU: вызова (`--question`, `--timeout-ms`) в `<scenario>.receipts.json`. Повтор с тем же ключом и равными параметрами
// RU: получает ответ по правилу сценария; повтор с другими параметрами записывается в FAKE_ORCA_LOG и отклоняется с
// RU: кодом 1 и `{"ok":false,"error":{"code":"request_mismatch",...}}` до применения правил сценария.
import { createHash } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs";

const args = process.argv.slice(2);
const valueAfter = (flag) => {
  const index = args.indexOf(flag);
  return index < 0 ? null : (args[index + 1] ?? null);
};

const key =
  args[0] === "orchestration" && args[1] === "ask"
    ? valueAfter("--retry-request")
    : null;

if (key !== null) {
  const scenario = process.env.FAKE_ORCA_SCENARIO ?? "/nonexistent";
  const receiptsPath = `${scenario}.receipts.json`;
  const receipts = existsSync(receiptsPath)
    ? JSON.parse(readFileSync(receiptsPath, "utf8"))
    : {};
  const digest = createHash("sha256")
    .update(
      JSON.stringify({
        question: valueAfter("--question"),
        timeoutMs: valueAfter("--timeout-ms"),
      }),
    )
    .digest("hex");
  const stored = receipts[key];
  if (stored === undefined) {
    receipts[key] = digest;
    if (process.env.FAKE_ORCA_SCENARIO) {
      writeFileSync(receiptsPath, JSON.stringify(receipts));
    }
  } else if (stored !== digest) {
    if (process.env.FAKE_ORCA_LOG) {
      appendFileSync(
        process.env.FAKE_ORCA_LOG,
        `${JSON.stringify({ argv: args })}\n`,
      );
    }
    process.stdout.write(
      `${JSON.stringify({
        ok: false,
        error: {
          code: "request_mismatch",
          message: `Mutation request ${key} was already used with different input.`,
        },
      })}\n`,
    );
    process.exit(1);
  }
}

await import("../human-interface-questions-44ef99e2/fake-orca.mjs");
