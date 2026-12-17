// EN: Fake list command: prints candidate ids as lines or JSON, or fails; records argv and cwd to FAKE_LIST_LOG.
// RU: Фиктивная команда списка: печатает идентификаторы строками или JSON либо завершается ошибкой; пишет argv и cwd в FAKE_LIST_LOG.
import { appendFileSync } from "node:fs";

const mode = process.argv[2];
const log = process.env.FAKE_LIST_LOG;
if (log) {
  appendFileSync(
    log,
    `${JSON.stringify({ argv: process.argv.slice(2), cwd: process.cwd() })}\n`,
  );
}
if (mode === "fail") {
  process.stderr.write("list failed\n");
  process.exit(7);
} else if (mode === "json") {
  process.stdout.write(
    `${JSON.stringify([
      { id: "model-a", tier: "fast", effort: ["low"] },
      { id: "model-b" },
    ])}\n`,
  );
} else {
  process.stdout.write("model-a\nmodel-b\n\n# comment line\nmodel-c\n");
}
