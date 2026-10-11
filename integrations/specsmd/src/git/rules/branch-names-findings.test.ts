// EN: Repro tests of build-and-validate-branch-names AC-5: the intent hash appears exactly once, at the end of a work name.
// RU: Тесты воспроизведения build-and-validate-branch-names AC-5: хеш интента встречается ровно один раз, в конце рабочего имени.
import { describe, expect, it } from "vitest";
import { DEFAULT_GIT_CONFIG, type GitConfig } from "../config/config.js";
import { classifyBranchName } from "./branch-names.js";

// EN: The relevant defaults spelled out, independent of the default table checked by git-config-schema.
// RU: Нужные значения по умолчанию заданы явно, независимо от таблицы из git-config-schema.
const CONFIG: GitConfig = {
  ...DEFAULT_GIT_CONFIG,
  base_branch: "dev",
  protected_branches: ["main", "dev"],
  remote: "origin",
  name_max_length: 120,
};

describe("classifyBranchName with a repeated intent hash", () => {
  it.each([
    {
      label: "example name repeating the hash",
      name: "feature/git-workflow--construction--git-cli-naming-87d7fac1--git-workflow-87d7fac1",
    },
    {
      label: "short name repeating the hash",
      name: "feature/x--construction--a-87d7fac1--b-87d7fac1",
    },
  ])(
    "build-and-validate-branch-names AC-5 a construction $label is invalid",
    ({ name }) => {
      const result = classifyBranchName(name, CONFIG);
      expect(result.kind).toBe("invalid");
      expect(result.problems?.length ?? 0).toBeGreaterThan(0);
    },
  );
});
