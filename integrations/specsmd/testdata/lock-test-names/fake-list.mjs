// EN: Stand-in for a runner list command: `fake-list <out> <mode> <calls> <source> [...ignored]`.
// EN: It appends its argv to `<calls>`, then copies `<source>` to `<out>` or misbehaves according to `<mode>`.
// RU: Замена команды перечня средства запуска: `fake-list <out> <mode> <calls> <source> [...игнорируется]`.
// RU: Дописывает свои аргументы в `<calls>`, затем копирует `<source>` в `<out>` или ведет себя по `<mode>`.
import { appendFileSync, copyFileSync, writeFileSync } from "node:fs";

const [out, mode, calls, source] = process.argv.slice(2);
appendFileSync(calls, `${JSON.stringify(process.argv.slice(2))}\n`);

if (mode === "fail") {
  process.stderr.write("list failed\n");
  process.exit(3);
}
if (mode === "slow") {
  await new Promise((done) => setTimeout(done, 4000));
}
if (mode === "garbage") {
  writeFileSync(out, "this is not json");
  process.exit(0);
}
if (mode === "nofile") {
  process.exit(0);
}
copyFileSync(source, out);
