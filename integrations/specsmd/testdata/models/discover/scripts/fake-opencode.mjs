// EN: Fake `opencode`: `models` prints ids; `run -m <id>` prints JSON events, an error event for ids that contain "bad".
// RU: Фиктивный `opencode`: `models` печатает идентификаторы; `run -m <id>` печатает события JSON, событие ошибки для идентификаторов с "bad".
const [command, ...rest] = process.argv.slice(2);
if (command === "models") {
  if (process.env.FAKE_OPENCODE_FAIL === "1") {
    process.exit(3);
  }
  process.stdout.write(
    [
      "anthropic/claude-x",
      "opencode/big-pickle",
      "opencode/alpha-free",
      "opencode/bad-free",
      "opencode/beta-free",
      "opencode/gpt-paid",
      "",
    ].join("\n"),
  );
} else if (command === "run") {
  const id = rest[rest.indexOf("-m") + 1] ?? "";
  process.stdout.write('{"type":"step_start"}\n');
  if (id.includes("bad")) {
    process.stdout.write(
      '{"type":"error","error":{"name":"ProviderAuthError","data":{"message":"SECRET-TEXT"}}}\n',
    );
  } else {
    process.stdout.write('{"type":"text","part":{"text":"ok"}}\n');
  }
}
