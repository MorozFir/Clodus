// EN: The third-party notice that listed skill and agent files refer to for license texts is a toolkit file: it is
// EN: listed in the manifest and shipped in the assembled package (story template-manifest, AC-1).
// RU: Уведомление о сторонних лицензиях, на которое ссылаются перечисленные файлы навыков и агентов, является файлом
// RU: инструментария: оно указано в манифесте и входит в собранный пакет (история template-manifest, AC-1).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, inject, test } from "vitest";
import { loadManifest } from "../../src/cli/manifest.js";
import { INSTALLER_DIR, MANIFEST_PATH, REPO_ROOT } from "./paths.js";

const NOTICE = ".claude/THIRD_PARTY_NOTICES.md";

describe("template-manifest", () => {
  describe("AC-1 third-party notices", () => {
    test("the license notice is a managed entry installed at the same path", () => {
      // EN: Arrange: the notice exists in the repository.
      // RU: Подготовка: уведомление существует в репозитории.
      expect(existsSync(join(REPO_ROOT, NOTICE))).toBe(true);

      // EN: Act.
      // RU: Действие.
      const manifest = loadManifest(MANIFEST_PATH);

      // EN: Assert.
      // RU: Проверка.
      expect(manifest.entries).toContainEqual({
        source: NOTICE,
        target: NOTICE,
        kind: "managed",
      });
    });

    test("the assembled package ships the license notice", () => {
      const assemble = inject("installerAssemble");
      expect(assemble.status, assemble.output).toBe(0);
      const shipped = join(INSTALLER_DIR, "dist", "templates", NOTICE);

      expect(existsSync(shipped), shipped).toBe(true);
      expect(readFileSync(shipped, "utf8")).toBe(
        readFileSync(join(REPO_ROOT, NOTICE), "utf8"),
      );
    });
  });
});
