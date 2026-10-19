// EN: Repro tests of review finding f-9b00f85f831a (configurable-target-branch#AC-7): a `target_branch` that passes the
// EN: syntax of the configuration but is not a valid git ref name makes every command that loads the configuration
// EN: exit 7 naming the key, including the read-only commands `status` and `id check`. Temporary repositories.
// RU: Тесты-воспроизведения замечания ревью f-9b00f85f831a (configurable-target-branch#AC-7): `target_branch`, который
// RU: проходит синтаксис конфигурации, но не является допустимым именем ссылки git, приводит к коду 7 с именем ключа
// RU: в каждой команде, загружающей конфигурацию, включая команды чтения `status` и `id check`. Временные репозитории.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  headsAndWorktrees,
  makeTopicEnv,
  porcelain,
  runGitCli,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const VALUES: { label: string; value: string }[] = [
  { label: "a double dot", value: "de..v" },
  { label: "a trailing slash", value: "dev/" },
  { label: "a .lock suffix", value: "dev.lock" },
];

const COMMANDS: { command: string; argv: readonly string[] }[] = [
  { command: "status", argv: ["status", "--intent", INTENT_ID] },
  {
    command: "id check",
    argv: ["id", "check", "--kind", "intent", "--id", INTENT_ID, "--no-fetch"],
  },
];

describe("target_branch that git refuses in read-only commands", () => {
  it.each(
    VALUES.flatMap((value) =>
      COMMANDS.map((command) => ({ ...value, ...command })),
    ),
  )(
    "configurable-target-branch#AC-7 a target_branch with $label that git refuses makes $command exit 7 naming the key",
    async ({ value, argv }) => {
      // EN: Arrange: the configuration names a target branch that git cannot hold as a ref.
      // RU: Подготовка: конфигурация называет целевую ветку, которую git не может хранить как ссылку.
      const env = makeTopicEnv({
        configExtra: [`target_branch: ${JSON.stringify(value)}`],
      });
      const before = headsAndWorktrees(env.repo);
      // EN: Act.
      // RU: Действие.
      const run = await runGitCli(env.topicDir, argv, {}, env.deps);
      // EN: Assert: exit 7 naming the key, nothing changed.
      // RU: Проверка: код 7 с именем ключа, ничего не изменено.
      expect(run.code, run.err).toBe(7);
      expect(run.err).toContain("target_branch");
      expect(run.err).not.toContain("unknown key");
      expect(headsAndWorktrees(env.repo)).toEqual(before);
      expect(porcelain(env.topicDir)).toBe("");
    },
  );
});
