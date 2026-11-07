// EN: Tests of the completion rule of the worker profile (story completion-rule-absolute-path AC-1, AC-2): the `node`
// EN: rule names the completion script of the coordinator root by its absolute path, so a script a worker writes at the
// EN: relative path or inside its worktree is never run; the root script resolves its modules from the root.
// RU: Тесты правила завершения профиля рабочего (история completion-rule-absolute-path AC-1, AC-2): правило `node`
// RU: называет скрипт завершения корня координатора по абсолютному пути, поэтому скрипт, записанный рабочим по
// RU: относительному пути или внутри своего worktree, никогда не запускается; скрипт корня находит свои модули в корне.
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { bashRuleMatches } from "../hook/worker-profile.js";
import { REPOSITORY_ROOT, makeTempDir } from "../shared/test-helpers.js";
import { buildPermissionProfile } from "./profile.js";
import {
  B,
  INTENT,
  cleanupTempDirs,
  makeRunFixture,
  startBolt,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

// EN: Bolt of the profiles built directly and the repository-relative completion script.
// RU: Болт профилей, построенных напрямую, и скрипт завершения относительно корня репозитория.
const BOLT = "demo-unit-runner-1a2b3c4d";
const SCRIPT = ".specsmd/aidlc/scripts/bolt-complete.cjs";

interface Rules {
  readonly allow: readonly string[];
  readonly deny: readonly string[];
}

interface Layout {
  // EN: Coordinator root (topic worktree).
  // RU: Корень координатора (worktree topic).
  readonly root: string;
  // EN: Bolt worktree, a sibling of the root as created by `aidlc-git bolt start --isolated`.
  // RU: Worktree болта, соседний с корнем, как его создает `aidlc-git bolt start --isolated`.
  readonly worktree: string;
}

function makeLayout(): Layout {
  const base = makeTempDir("aidlc-completion-");
  const root = join(base, "topic");
  const worktree = join(base, `bolt-${BOLT}`);
  mkdirSync(root, { recursive: true });
  mkdirSync(worktree, { recursive: true });
  return { root, worktree };
}

async function rulesOf(layout: Layout): Promise<Rules> {
  const profile = await buildPermissionProfile({
    root: layout.root,
    bolt: BOLT,
    intent: INTENT,
    unit: "demo-unit",
    type: "tdd-verified-construction-bolt",
    worktree: layout.worktree,
    ownedPaths: ["src/**"],
  });
  return profile.permissions;
}

// EN: Some allow rule matches the command.
// RU: Какое-либо правило allow совпадает с командой.
const allowedBy = (rules: Rules, command: string): boolean =>
  rules.allow.some((rule) => bashRuleMatches(rule, command, "allow"));

// EN: The command runs without a prompt: an allow rule matches and no deny rule does.
// RU: Команда выполняется без запроса: совпадает правило allow и не совпадает ни одно правило deny.
const permitted = (rules: Rules, command: string): boolean =>
  allowedBy(rules, command) &&
  !rules.deny.some((rule) => bashRuleMatches(rule, command, "deny"));

// EN: Allow rules that name the completion script.
// RU: Правила allow, называющие скрипт завершения.
const completionRules = (rules: Rules): string[] =>
  rules.allow.filter((rule) => rule.includes("bolt-complete.cjs"));

// EN: Command prefix of a `Bash(<prefix>:*)` rule, `null` for another form.
// RU: Префикс команды правила `Bash(<prefix>:*)`, `null` для другой формы.
function prefixOf(rule: string): string | null {
  const match = /^Bash\((.*):\*\)$/.exec(rule);
  return match === null ? null : (match[1] ?? null);
}

// EN: True when `path` is `dir` or lies below it.
// RU: True, если `path` равен `dir` или лежит внутри него.
const inside = (path: string, dir: string): boolean =>
  path === dir || path.startsWith(`${dir}/`);

describe("completion rule of the worker profile", () => {
  it("completion-rule-absolute-path#AC-1 profile completion rule names an absolute path outside the worktree", async () => {
    // EN: Arrange: the root and the bolt worktree side by side, and a worktree inside the root.
    // RU: Подготовка: корень и worktree болта рядом, а также worktree внутри корня.
    const sibling = makeLayout();
    const nested = { root: sibling.root, worktree: join(sibling.root, "wt") };

    for (const layout of [sibling, nested]) {
      // EN: Act.
      // RU: Действие.
      const rules = await rulesOf(layout);

      // EN: Assert: exactly one completion rule, the absolute script of the root with the bolt id.
      // RU: Проверка: ровно одно правило завершения - абсолютный скрипт корня с id болта.
      const expected = `Bash(node ${layout.root}/${SCRIPT} ${BOLT}:*)`;
      expect(completionRules(rules), layout.worktree).toEqual([expected]);
      const words = (prefixOf(expected) ?? "").split(" ");
      const script = words[1] ?? "";
      expect(isAbsolute(script), layout.worktree).toBe(true);
      expect(inside(script, layout.root), layout.worktree).toBe(true);
      expect(inside(script, layout.worktree), layout.worktree).toBe(false);
      expect(
        rules.allow.some(
          (rule) =>
            rule.includes(`node ${SCRIPT}`) ||
            rule.includes(`node ./${SCRIPT}`) ||
            rule.includes(`${layout.worktree}/${SCRIPT}`),
        ),
        layout.worktree,
      ).toBe(false);
      expect(
        permitted(rules, `node ${layout.root}/${SCRIPT} ${BOLT}`),
        layout.worktree,
      ).toBe(true);
    }
  });

  it("completion-rule-absolute-path#AC-2 relative script path is not allowed by the profile", async () => {
    // EN: Arrange: a script the worker wrote at the relative path inside its worktree.
    // RU: Подготовка: скрипт, который рабочий записал по относительному пути внутри своего worktree.
    const layout = makeLayout();
    const planted = join(layout.worktree, SCRIPT);
    mkdirSync(dirname(planted), { recursive: true });
    writeFileSync(planted, "process.exit(0);\n");
    const rules = await rulesOf(layout);

    // EN: Act and assert: every form that runs the planted file is denied by `dontAsk` (no allow rule matches).
    // RU: Действие и проверка: каждая форма запуска подложенного файла запрещается `dontAsk` (нет совпадающего allow).
    for (const command of [
      `node ${SCRIPT} ${BOLT}`,
      `node ./${SCRIPT} ${BOLT}`,
      `node ${planted} ${BOLT}`,
      `node ${layout.worktree}//${SCRIPT} ${BOLT}`,
    ]) {
      expect(allowedBy(rules, command), command).toBe(false);
    }
    expect(permitted(rules, `node ${layout.root}/${SCRIPT} ${BOLT}`)).toBe(
      true,
    );
  });

  it("completion-rule-absolute-path#AC-1 the allowed completion command resolves the modules of the root script from a worktree without node_modules", async () => {
    // EN: Arrange: a root whose completion script needs `fs-extra` and `js-yaml`, installed only in the root.
    // RU: Подготовка: корень, скрипт завершения которого требует `fs-extra` и `js-yaml`, установленные только в корне.
    const layout = makeLayout();
    const script = join(layout.root, SCRIPT);
    mkdirSync(dirname(script), { recursive: true });
    writeFileSync(
      script,
      "require('fs-extra'); require('js-yaml'); process.stdout.write('modules-ok ' + process.argv[2]);\n",
    );
    const modules = join(layout.root, "node_modules");
    mkdirSync(modules, { recursive: true });
    for (const name of ["fs-extra", "js-yaml"]) {
      const installed = join(REPOSITORY_ROOT, "node_modules", name);
      expect(existsSync(installed), name).toBe(true);
      symlinkSync(installed, join(modules, name), "dir");
    }
    const rules = await rulesOf(layout);
    const prefix = prefixOf(completionRules(rules)[0] ?? "") ?? "";
    const [program, ...args] = prefix.split(" ");
    expect(program).toBe("node");

    // EN: Act: the allowed command, run from the bolt worktree without NODE_PATH.
    // RU: Действие: разрешенная команда, запущенная из worktree болта без NODE_PATH.
    const result = spawnSync(process.execPath, args, {
      cwd: layout.worktree,
      encoding: "utf8",
      env: { PATH: process.env["PATH"] ?? "", HOME: process.env["HOME"] ?? "" },
    });

    // EN: Assert: the root script ran and found its modules.
    // RU: Проверка: скрипт корня выполнился и нашел свои модули.
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toBe(`modules-ok ${BOLT}`);
  });

  it("completion-rule-absolute-path#AC-1 an orca start writes a brief whose completion command the written profile allows", async () => {
    // EN: Arrange.
    // RU: Подготовка.
    const fixture = makeRunFixture();

    // EN: Act.
    // RU: Действие.
    const result = await startBolt(fixture, B.long, "orca");

    // EN: Assert: the brief names the absolute completion command of the root and the profile allows exactly it.
    // RU: Проверка: задание называет абсолютную команду завершения корня, и профиль разрешает именно ее.
    const brief = readFileSync(String(result["brief"]), "utf8");
    const command =
      /`(node [^`]*bolt-complete\.cjs [^`]*)`/.exec(brief)?.[1] ?? "";
    expect(command).toBe(`node ${fixture.root}/${SCRIPT} ${B.long}`);
    const parsed = JSON.parse(
      readFileSync(String(result["permission_profile"]), "utf8"),
    ) as { permissions: Rules };
    expect(permitted(parsed.permissions, command)).toBe(true);
    expect(allowedBy(parsed.permissions, `node ${SCRIPT} ${B.long}`)).toBe(
      false,
    );
  });
});
