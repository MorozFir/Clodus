// EN: Invalid `notify` block of the personal autonomy file `memory-bank/autonomy.local.yaml` (story local-overlay-loader,
// EN: AC-3): the error names the file that holds the defect and exits with the configuration code 5.
// RU: Неверный блок `notify` в персональном файле автономности `memory-bank/autonomy.local.yaml` (история
// RU: local-overlay-loader, AC-3): ошибка называет файл, содержащий дефект, и завершается с кодом конфигурации 5.
import { afterEach, describe, expect, it } from "vitest";
import { AutonomyConfigError } from "../autonomy/errors.js";
import { readNotifySettings } from "../run/questions/notify.js";
import { cleanupTempDirs, makeTempDir, writeFiles } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const PROJECT_PATH = "memory-bank/autonomy.yaml";
const PERSONAL_PATH = "memory-bank/autonomy.local.yaml";
const PROJECT_HEAD = "schema: aidlc-autonomy/v1\ndefault_level: supervised\n";

// EN: An invalid notify block and the key the error must name.
// RU: Неверный блок notify и ключ, который должна назвать ошибка.
interface NotifyDefect {
  readonly kind: string;
  readonly block: string;
  readonly key: string;
}

const DEFECTS: readonly NotifyDefect[] = [
  {
    kind: "enabled is not a boolean",
    block: 'notify:\n  enabled: "yes"\n',
    key: "notify.enabled",
  },
  {
    kind: "unknown key",
    block: "notify:\n  bogus: 1\n",
    key: "notify.bogus",
  },
  {
    kind: "negative repeat interval",
    block: "notify:\n  repeat_after_s: -1\n",
    key: "notify.repeat_after_s",
  },
  {
    kind: "empty command",
    block: "notify:\n  command: []\n",
    key: "notify.command",
  },
  {
    kind: "unknown command placeholder",
    block: 'notify:\n  command: ["notify-send", "{nope}"]\n',
    key: "notify.command",
  },
];

function makeRoot(files: Record<string, string>): string {
  const root = makeTempDir("aidlc-overlay-notify-");
  writeFiles(root, files);
  return root;
}

// EN: The error of a refused read; the test fails when the read succeeds or throws another error type.
// RU: Ошибка отклоненного чтения; тест падает, если чтение успешно или бросает ошибку другого типа.
async function refusalOf(
  action: () => Promise<unknown>,
): Promise<AutonomyConfigError> {
  let caught: unknown = undefined;
  try {
    await action();
  } catch (error) {
    caught = error;
  }
  expect(caught, "the read must be refused").toBeInstanceOf(
    AutonomyConfigError,
  );
  return caught as AutonomyConfigError;
}

function expectNamesFile(
  error: AutonomyConfigError,
  file: string,
  key: string,
  label: string,
): void {
  expect(error.exitCode, label).toBe(5);
  expect(error.file, label).toBe(file);
  expect(error.message, label).toContain(file);
  expect(error.key, label).toBe(key);
}

describe("settings overlay personal notify block", () => {
  it("f-4b5dec27323d an invalid key or value in the personal notify block is refused with exit 5 naming the personal file", async () => {
    for (const defect of DEFECTS) {
      for (const project of [
        PROJECT_HEAD,
        `${PROJECT_HEAD}notify:\n  enabled: true\n  repeat_after_s: 60\n`,
      ]) {
        // EN: Arrange: a valid project file and a personal file whose notify block holds the defect.
        // RU: Подготовка: корректный файл проекта и персональный файл, блок notify которого содержит дефект.
        const root = makeRoot({
          [PROJECT_PATH]: project,
          [PERSONAL_PATH]: defect.block,
        });

        // EN: Act: read the notify settings.
        // RU: Действие: чтение настроек notify.
        const error = await refusalOf(() => readNotifySettings(root));

        // EN: Assert: the error names the personal file and the key, exit code 5.
        // RU: Проверка: ошибка называет персональный файл и ключ, код завершения 5.
        expectNamesFile(
          error,
          PERSONAL_PATH,
          defect.key,
          `${defect.kind}; project notify block: ${project.includes("notify") ? "present" : "absent"}`,
        );
      }
    }
  });

  it("f-4b5dec27323d an invalid key or value in the project notify block still names the project file", async () => {
    for (const defect of DEFECTS) {
      // EN: The valid personal file sets no notify key, so the merge cannot hide the project defect.
      // RU: Корректный персональный файл не задает ключей notify, поэтому слияние не скрывает дефект проекта.
      for (const personal of [null, "schema: aidlc-autonomy/v1\n"]) {
        // EN: Arrange: the defect sits in the committed file; the personal file is absent or valid.
        // RU: Подготовка: дефект находится в коммитируемом файле; персональный файл отсутствует или корректен.
        const files: Record<string, string> = {
          [PROJECT_PATH]: `${PROJECT_HEAD}${defect.block}`,
        };
        if (personal !== null) {
          files[PERSONAL_PATH] = personal;
        }
        const root = makeRoot(files);

        // EN: Act: read the notify settings.
        // RU: Действие: чтение настроек notify.
        const error = await refusalOf(() => readNotifySettings(root));

        // EN: Assert: the error names the project file and the key, exit code 5.
        // RU: Проверка: ошибка называет файл проекта и ключ, код завершения 5.
        expectNamesFile(
          error,
          PROJECT_PATH,
          defect.key,
          `${defect.kind}; personal file: ${personal === null ? "absent" : "valid"}`,
        );
      }
    }
  });
});
