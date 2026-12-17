#!/usr/bin/env node
// EN: Strict fake Orca command line for tests: the behaviour of `fake-orca.mjs`, except that a call whose
// EN: `--retry-request` value is not a UUID (the only form Orca 1.4.230 accepts) is recorded in FAKE_ORCA_LOG and
// EN: rejected with exit 1 and `{"ok":false,"error":{"code":"invalid_argument",...}}` before any scenario rule applies.
// RU: Строгая поддельная командная строка Orca для тестов: поведение `fake-orca.mjs`, но вызов, у которого значение
// RU: `--retry-request` не является UUID (единственная форма, которую принимает Orca 1.4.230), записывается в
// RU: FAKE_ORCA_LOG и отклоняется с кодом 1 и `{"ok":false,"error":{"code":"invalid_argument",...}}` до применения
// RU: правил сценария.
import { appendFileSync } from "node:fs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const args = process.argv.slice(2);
const isRejected = args.some(
  (arg, index) =>
    arg === "--retry-request" && !UUID.test(args[index + 1] ?? ""),
);

if (isRejected) {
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
        code: "invalid_argument",
        message:
          "--retry-request must be the UUID Orca reported for the original request",
      },
    })}\n`,
  );
  process.exit(1);
}

await import("./fake-orca.mjs");
