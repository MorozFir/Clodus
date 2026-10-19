// EN: Repro tests of review finding f-55f32264e34a (session-bolt-on-topic#AC-5): the exclusivity check of session bolts
// EN: fails closed; an active session record of another bolt of the intent that cannot be read as a bolt record still
// EN: refuses a second session bolt with exit 3 naming that bolt, and nothing is written. Temporary repositories.
// RU: Тесты-воспроизведения замечания ревью f-55f32264e34a (session-bolt-on-topic#AC-5): проверка исключительности
// RU: болтов сессии отказывает при сомнении; активная запись сессии другого болта интента, которую нельзя прочитать как
// RU: запись болта, по-прежнему отклоняет второй болт сессии с кодом 3 с именем этого болта, и ничего не пишется.
// RU: Временные репозитории.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, writeFiles } from "../../shared/test-helpers.js";
import {
  OTHER_BOLT,
  PLANNED_BOLT,
  STATE_V2,
  TOPIC_X,
  boltFileOf,
  headsAndWorktrees,
  makeTopicEnv,
  plannedBoltMd,
  runGitCli,
  workTreeFiles,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const OWNED_LIST = 'owned_paths:\n  - "src/**"';

describe("session bolt exclusivity with an unreadable record", () => {
  it.each([
    {
      label: "owned_paths that is not a list",
      edit: (text: string): string =>
        text.replace(OWNED_LIST, "owned_paths: src/**"),
    },
    {
      label: "a unit that is not a kebab-case slug",
      edit: (text: string): string =>
        text.replace(/^unit: .*$/m, "unit: Core_Bad"),
    },
  ])(
    "session-bolt-on-topic#AC-5 an active session bolt of the intent whose record has $label refuses another session bolt with exit 3 naming it",
    async ({ edit }) => {
      // EN: Arrange: another bolt of the intent is an active session bolt; its record was edited during the bolt so
      // EN: that it is no longer a valid bolt record.
      // RU: Подготовка: другой болт интента - активный болт сессии; его запись изменена во время болта так, что она
      // RU: больше не является допустимой записью болта.
      const env = makeTopicEnv();
      const valid = plannedBoltMd(OTHER_BOLT, {
        status: "in-progress",
        git: {
          schema: STATE_V2,
          provider: null,
          branch: TOPIC_X,
          worktree: env.topicDir,
          base_commit: env.tip,
        },
      });
      const broken = edit(valid);
      expect(broken).not.toBe(valid);
      writeFiles(env.topicDir, { [boltFileOf(OTHER_BOLT)]: broken });
      const before = headsAndWorktrees(env.repo);
      const files = workTreeFiles(env.topicDir);
      // EN: Act.
      // RU: Действие.
      const run = await runGitCli(
        env.topicDir,
        ["bolt", "start", PLANNED_BOLT],
        {},
        env.deps,
      );
      // EN: Assert: exit 3 naming the bolt of the unreadable record; refs, worktrees and work tree unchanged.
      // RU: Проверка: код 3 с именем болта нечитаемой записи; ссылки, worktree и рабочее дерево не изменены.
      expect(run.code, run.err).toBe(3);
      expect(run.err).toContain(OTHER_BOLT);
      expect(headsAndWorktrees(env.repo)).toEqual(before);
      expect(workTreeFiles(env.topicDir)).toEqual(files);
    },
  );
});
