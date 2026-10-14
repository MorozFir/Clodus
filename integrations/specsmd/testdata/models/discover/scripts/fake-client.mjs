// EN: Fake client for probe tests: appends its arguments to the file named by FAKE_CLIENT_LOG and prints a marker text.
// RU: Фиктивный клиент для тестов проверки: дописывает свои аргументы в файл из FAKE_CLIENT_LOG и печатает маркерный текст.
import { appendFileSync } from "node:fs";

export const MARKER = "PROBE-OUTPUT-MARKER-7f3a91";
const args = process.argv.slice(2);
const log = process.env.FAKE_CLIENT_LOG;
if (log) {
  appendFileSync(log, `${JSON.stringify(args)}\n`);
}
process.stdout.write(`${MARKER} account=person@example.invalid\n`);
process.stderr.write(`${MARKER} stderr\n`);
const id = args[args.indexOf("--model") + 1] ?? "";
if (id.includes("signal")) {
  process.kill(process.pid, "SIGKILL");
} else if (id.includes("fail")) {
  process.exit(3);
}
