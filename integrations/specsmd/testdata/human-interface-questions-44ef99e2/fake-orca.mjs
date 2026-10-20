#!/usr/bin/env node
// EN: Fake Orca command line for tests. Each call appends `{"argv":[...]}` (arguments after the binary) as one JSON line
// EN: to the file named by FAKE_ORCA_LOG, then answers from the scenario file named by FAKE_ORCA_SCENARIO:
// EN:   {"rules":[{"match":["orchestration","check"],"has":["--ack"],"lacks":["--wait"],"times":1,
// EN:              "delayMs":0,"exitCode":0,"stdout":{...}|"text","stderr":"text"}]}
// EN: The first rule whose `match` is a prefix of the arguments, whose `has` tokens are all present, whose `lacks`
// EN: tokens are all absent and whose `times` is not used up answers. A stdout object is printed as JSON; the text
// EN: `@@QID@@` in it is replaced by the `id` of the JSON value after `--question`, or by the last such id when the
// EN: call has no `--question` (for `ask --resume`). Without a matching rule the call exits 1. Use counters and the
// EN: last id live in `<scenario>.used.json`.
// RU: Поддельная командная строка Orca для тестов. Каждый вызов дописывает `{"argv":[...]}` (аргументы после имени
// RU: программы) одной строкой JSON в файл из FAKE_ORCA_LOG и отвечает по файлу сценария из FAKE_ORCA_SCENARIO (формат
// RU: выше). Отвечает первое правило, у которого `match` - префикс аргументов, все токены `has` присутствуют, все
// RU: токены `lacks` отсутствуют, а лимит `times` не исчерпан. Объект stdout печатается как JSON; текст `@@QID@@` в нем
// RU: заменяется на `id` JSON-значения после `--question` либо, если `--question` нет (для `ask --resume`), на последний
// RU: такой id. Без подходящего правила вызов завершается с кодом 1. Счетчики использования и последний id хранятся в
// RU: `<scenario>.used.json`.
import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs";

const args = process.argv.slice(2);
const logPath = process.env.FAKE_ORCA_LOG;
const scenarioPath = process.env.FAKE_ORCA_SCENARIO;
if (logPath) {
  appendFileSync(logPath, `${JSON.stringify({ argv: args })}\n`);
}

const scenario =
  scenarioPath && existsSync(scenarioPath)
    ? JSON.parse(readFileSync(scenarioPath, "utf8"))
    : { rules: [] };
const usedPath = `${scenarioPath ?? "/nonexistent"}.used.json`;
const used =
  scenarioPath && existsSync(usedPath)
    ? JSON.parse(readFileSync(usedPath, "utf8"))
    : {};

const matches = (rule) =>
  (rule.match ?? []).every((token, index) => args[index] === token) &&
  (rule.has ?? []).every((token) => args.includes(token)) &&
  (rule.lacks ?? []).every((token) => !args.includes(token));

let questionId = String(used.lastQuestionId ?? "");
const questionAt = args.indexOf("--question");
if (questionAt >= 0) {
  try {
    questionId = String(JSON.parse(args[questionAt + 1] ?? "").id ?? "");
  } catch {
    questionId = "";
  }
  used.lastQuestionId = questionId;
}

const index = (scenario.rules ?? []).findIndex(
  (rule, position) =>
    matches(rule) &&
    (rule.times === undefined || (used[position] ?? 0) < rule.times),
);
if (index < 0) {
  process.stderr.write(
    `fake-orca: no scenario rule for ${JSON.stringify(args)}\n`,
  );
  process.exit(1);
}
used[index] = (used[index] ?? 0) + 1;
if (scenarioPath) {
  writeFileSync(usedPath, JSON.stringify(used));
}
const rule = scenario.rules[index];
const respond = () => {
  if (rule.stdout !== undefined) {
    const text =
      typeof rule.stdout === "string"
        ? rule.stdout
        : JSON.stringify(rule.stdout);
    process.stdout.write(`${text.split("@@QID@@").join(questionId)}\n`);
  }
  if (rule.stderr !== undefined) {
    process.stderr.write(`${rule.stderr}\n`);
  }
  process.exitCode = rule.exitCode ?? 0;
};
if (rule.delayMs) {
  setTimeout(respond, rule.delayMs);
} else {
  respond();
}
