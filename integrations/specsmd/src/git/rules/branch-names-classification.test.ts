// EN: Test of story integration-state-from-git (AC-8): `classifyBranchName` returns only the kind and the problems of a
// EN: name, so no caller can read an intent, stage, bolt segment, topic or bolt id out of a branch name (rule R1).
// RU: Тест истории integration-state-from-git (AC-8): `classifyBranchName` возвращает только вид и проблемы имени,
// RU: поэтому ни один вызывающий код не может прочитать интент, стадию, сегмент болта, topic или id болта из имени
// RU: ветки (правило R1).
import { describe, expect, it } from "vitest";
import { DEFAULT_GIT_CONFIG } from "../config/config.js";
import { classifyBranchName } from "./branch-names.js";

describe("classifyBranchName carries no ids", () => {
  it.each([
    { name: "feature/x", kind: "topic" },
    { name: "fix/memory-ttl", kind: "topic" },
    {
      name: "feature/x--construction--core-work--alpha-1a2b3c4d",
      kind: "work",
    },
    { name: "feature/x--inception--alpha-1a2b3c4d", kind: "work" },
    { name: "bolt/core-naming-1a2b3c4d", kind: "bolt" },
    { name: "release/1.2.0", kind: "release" },
    { name: "hotfix/broken-login", kind: "hotfix" },
  ])(
    "integration-state-from-git#AC-8 the classification of $name is kind $kind with no property other than kind and problems",
    ({ name, kind }) => {
      const classified = classifyBranchName(name, DEFAULT_GIT_CONFIG);
      expect(classified.kind).toBe(kind);
      expect(
        Object.keys(classified).filter(
          (key) => key !== "kind" && key !== "problems",
        ),
      ).toEqual([]);
    },
  );

  it.each([
    { name: "main", kind: "protected" },
    { name: "foo/x", kind: "invalid" },
  ])(
    "regression integration-state-from-git#AC-8 the classification of $name is kind $kind with no property other than kind and problems",
    ({ name, kind }) => {
      const classified = classifyBranchName(name, DEFAULT_GIT_CONFIG);
      expect(classified.kind).toBe(kind);
      expect(
        Object.keys(classified).filter(
          (key) => key !== "kind" && key !== "problems",
        ),
      ).toEqual([]);
    },
  );
});
