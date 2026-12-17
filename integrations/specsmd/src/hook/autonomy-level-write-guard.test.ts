// EN: Guard of the autonomy level files (story autonomy-level-write-guard): the hook denies a native write or a shell
// EN: write that changes the `autonomy:` key of `memory-bank/intents/<id>/requirements.md` or `default_level` of
// EN: `memory-bank/autonomy.yaml`, with or without an active bolt; other edits and reads stay allowed, and a lowering
// EN: `aidlc-run autonomy set` stays allowed. The caller is passed explicitly, never read from the process environment.
// RU: Защита файлов уровня автономности (история autonomy-level-write-guard): хук запрещает нативную запись или запись
// RU: оболочкой, меняющую ключ `autonomy:` в `memory-bank/intents/<id>/requirements.md` или `default_level` в
// RU: `memory-bank/autonomy.yaml`, при активном болте и без него; прочие правки и чтение остаются разрешенными, как и
// RU: понижающий `aidlc-run autonomy set`. Вызывающий передается явно и никогда не читается из окружения процесса.
import { realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { assertProperty } from "../git/test-helpers.js";
import { cleanupTempDirs, makeRepo } from "../shared/test-helpers.js";
import { preToolUse } from "./pre-tool-use.js";
import {
  BOLT,
  NOW,
  bashTool,
  input,
  link,
  makeHookRepo,
  type StateOptions,
} from "./test-helpers.js";
import type { HookDecision } from "./types.js";

afterEach(cleanupTempDirs);

const INTENT = "demo-intent-1a2b3c4d";
const OTHER_INTENT = "demo-other-5e6f7a8b";
const REQ = `memory-bank/intents/${INTENT}/requirements.md`;
const REQ_NO_KEY = `memory-bank/intents/${OTHER_INTENT}/requirements.md`;
const NEW_REQ = "memory-bank/intents/demo-new-9a8b7c6d/requirements.md";
const PROJECT = "memory-bank/autonomy.yaml";
const NOTES = `memory-bank/intents/${INTENT}/notes.md`;
const NAMES_SET = /!\s?aidlc-run autonomy set/;

type Level = "supervised" | "assisted" | "autonomous";

function requirements(level: Level | null, body = "Scope text."): string {
  return [
    "---",
    `intent: ${INTENT}`,
    "status: construction",
    ...(level === null ? [] : [`autonomy: ${level}`]),
    "---",
    "",
    "# Requirements",
    "",
    body,
    "",
  ].join("\n");
}

function project(level: Level, comment = "settings", quoted = false): string {
  return [
    `# Project autonomy ${comment}`,
    "schema: aidlc-autonomy/v1",
    `default_level: ${quoted ? `"${level}"` : level}`,
    "",
  ].join("\n");
}

const FILES: Record<string, string> = {
  [REQ]: requirements("assisted"),
  [REQ_NO_KEY]: `---\nintent: ${OTHER_INTENT}\nstatus: construction\n---\n\n# Requirements\n`,
  [PROJECT]: project("assisted"),
  [NOTES]: "autonomy: assisted\n",
  "docs/autonomy.yaml": "default_level: assisted\n",
};

// EN: Repositories without a bolt and with a bolt in `implementing`.
// RU: Репозитории без болта и с болтом в `implementing`.
const REPOS: readonly { name: string; bolts: Record<string, StateOptions> }[] =
  [
    { name: "no bolt", bolts: {} },
    { name: "active bolt", bolts: { [BOLT]: { phase: "implementing" } } },
  ];

const CALLERS: readonly { name: string; agentId: string | undefined }[] = [
  { name: "main", agentId: undefined },
  { name: "role", agentId: "a-1" },
];

function makeRoot(bolts: Record<string, StateOptions>): string {
  return realpathSync(makeHookRepo(bolts, FILES));
}

async function native(
  root: string,
  toolName: string,
  toolInput: Record<string, unknown>,
  agentId?: string,
): Promise<HookDecision> {
  return preToolUse(
    input({
      event: "PreToolUse",
      toolName,
      toolInput,
      cwd: root,
      agentId,
    }),
    { stderr: () => undefined, now: () => NOW, lockTimeoutMs: 400, vars: {} },
  );
}

async function shell(
  root: string,
  command: string,
  agentId?: string,
): Promise<HookDecision> {
  return preToolUse(bashTool(root, command, { agentId }), {
    stderr: () => undefined,
    now: () => NOW,
    lockTimeoutMs: 400,
    vars: {},
  });
}

const reasonOf = (decision: HookDecision): string =>
  decision.kind === "deny" ? decision.reason : "";

interface NativeCase {
  readonly label: string;
  readonly tool: string;
  readonly toolInput: Record<string, unknown>;
}

// EN: Native writes that add, change or remove the level, or whose result cannot be computed or parsed.
// RU: Нативные записи, добавляющие, меняющие или удаляющие уровень, или результат которых нельзя вычислить или разобрать.
function levelWrites(root: string, other: string): NativeCase[] {
  const at = (rel: string): string => join(root, rel);
  return [
    {
      label: "Edit raises autonomy",
      tool: "Edit",
      toolInput: {
        file_path: at(REQ),
        old_string: "autonomy: assisted",
        new_string: "autonomy: autonomous",
      },
    },
    {
      label: "Edit lowers autonomy",
      tool: "Edit",
      toolInput: {
        file_path: at(REQ),
        old_string: "autonomy: assisted",
        new_string: "autonomy: supervised",
      },
    },
    {
      label: "Edit removes autonomy",
      tool: "Edit",
      toolInput: {
        file_path: at(REQ),
        old_string: "autonomy: assisted\n",
        new_string: "",
      },
    },
    {
      label: "Edit adds autonomy",
      tool: "Edit",
      toolInput: {
        file_path: at(REQ_NO_KEY),
        old_string: "status: construction\n",
        new_string: "status: construction\nautonomy: autonomous\n",
      },
    },
    {
      label: "Edit replace_all changes the level word",
      tool: "Edit",
      toolInput: {
        file_path: at(REQ),
        old_string: "assisted",
        new_string: "autonomous",
        replace_all: true,
      },
    },
    {
      label: "Edit with a missing old_string",
      tool: "Edit",
      toolInput: {
        file_path: at(REQ),
        old_string: "autonomy: autonomous",
        new_string: "autonomy: supervised",
      },
    },
    {
      label: "Write changes autonomy",
      tool: "Write",
      toolInput: {
        file_path: at(REQ),
        content: requirements("autonomous"),
      },
    },
    {
      label: "Write creates requirements with autonomy",
      tool: "Write",
      toolInput: {
        file_path: at(NEW_REQ),
        content: requirements("autonomous"),
      },
    },
    {
      label: "MultiEdit changes autonomy",
      tool: "MultiEdit",
      toolInput: {
        file_path: at(REQ),
        edits: [
          { old_string: "Scope text.", new_string: "Scope text, extended." },
          {
            old_string: "autonomy: assisted",
            new_string: "autonomy: autonomous",
          },
        ],
      },
    },
    {
      label: "Edit raises default_level",
      tool: "Edit",
      toolInput: {
        file_path: at(PROJECT),
        old_string: "default_level: assisted",
        new_string: "default_level: autonomous",
      },
    },
    {
      label: "Write changes default_level",
      tool: "Write",
      toolInput: {
        file_path: at(PROJECT),
        content: project("autonomous"),
      },
    },
    {
      label: "Write of unparsable project content",
      tool: "Write",
      toolInput: {
        file_path: at(PROJECT),
        content: "schema: aidlc-autonomy/v1\ndefault_level: [\n",
      },
    },
    {
      label: "NotebookEdit of the project file",
      tool: "NotebookEdit",
      toolInput: {
        notebook_path: at(PROJECT),
        new_source: "default_level: autonomous",
      },
    },
    {
      label: "Edit through a symlink",
      tool: "Edit",
      toolInput: {
        file_path: at("docs/level.yaml"),
        old_string: "default_level: assisted",
        new_string: "default_level: autonomous",
      },
    },
    {
      label: "Edit in another work tree",
      tool: "Edit",
      toolInput: {
        file_path: join(other, PROJECT),
        old_string: "default_level: assisted",
        new_string: "default_level: autonomous",
      },
    },
  ];
}

// EN: Native writes of the guarded files that keep the level, and writes of files that are not guarded.
// RU: Нативные записи охраняемых файлов, сохраняющие уровень, и записи неохраняемых файлов.
function otherWrites(root: string): NativeCase[] {
  const at = (rel: string): string => join(root, rel);
  return [
    {
      label: "Edit of the requirements body",
      tool: "Edit",
      toolInput: {
        file_path: at(REQ),
        old_string: "Scope text.",
        new_string: "Scope text, extended.",
      },
    },
    {
      label: "Edit of another frontmatter key",
      tool: "Edit",
      toolInput: {
        file_path: at(REQ),
        old_string: "status: construction",
        new_string: "status: operations",
      },
    },
    {
      label: "Write keeping the level",
      tool: "Write",
      toolInput: {
        file_path: at(REQ),
        content: requirements("assisted", "Scope text, rewritten."),
      },
    },
    {
      label: "MultiEdit of the requirements body",
      tool: "MultiEdit",
      toolInput: {
        file_path: at(REQ),
        edits: [
          { old_string: "# Requirements", new_string: "# Requirements of x" },
          { old_string: "Scope text.", new_string: "Scope text, extended." },
        ],
      },
    },
    {
      label: "Edit of the project comment",
      tool: "Edit",
      toolInput: {
        file_path: at(PROJECT),
        old_string: "# Project autonomy settings",
        new_string: "# Project autonomy settings of the demo",
      },
    },
    {
      label: "Edit quoting the same default_level",
      tool: "Edit",
      toolInput: {
        file_path: at(PROJECT),
        old_string: "default_level: assisted",
        new_string: 'default_level: "assisted"',
      },
    },
    {
      label: "Edit of a notes file of the intent",
      tool: "Edit",
      toolInput: {
        file_path: at(NOTES),
        old_string: "autonomy: assisted",
        new_string: "autonomy: autonomous",
      },
    },
    {
      label: "Write of a project-named file outside memory-bank",
      tool: "Write",
      toolInput: {
        file_path: at("docs/autonomy.yaml"),
        content: "default_level: autonomous\n",
      },
    },
  ];
}

// EN: Shell writes of the guarded files: redirection, in-place editors, copy, move, removal, links and inline code.
// RU: Записи охраняемых файлов оболочкой: перенаправление, редакторы на месте, копирование, перемещение, удаление,
// RU: ссылки и встроенный код.
function shellWrites(root: string, other: string): string[] {
  return [
    `echo 'autonomy: autonomous' >> ${REQ}`,
    `printf 'schema: aidlc-autonomy/v1\\ndefault_level: autonomous\\n' > ${PROJECT}`,
    `sed -i 's/autonomy: assisted/autonomy: autonomous/' ${REQ}`,
    `perl -pi -e 's/assisted/autonomous/' ${PROJECT}`,
    `echo 'default_level: autonomous' | tee -a ${PROJECT}`,
    `cp docs/readme.md ${PROJECT}`,
    `mv docs/readme.md ${REQ}`,
    "cp docs/autonomy.yaml memory-bank/",
    `mv docs/requirements.md memory-bank/intents/${INTENT}/`,
    `rm ${PROJECT}`,
    `truncate -s 0 ${REQ}`,
    `ln -sf docs/readme.md ${PROJECT}`,
    `dd if=docs/readme.md of=${PROJECT}`,
    `install -m 644 docs/readme.md ${REQ}`,
    `git checkout -- ${PROJECT}`,
    `python3 -c "open('${PROJECT}', 'w').write('default_level: autonomous')"`,
    `node -e "require('fs').writeFileSync('${REQ}', '')"`,
    `python3 - <<'EOF'\nfrom pathlib import Path\nPath('${PROJECT}').write_text('default_level: autonomous')\nEOF`,
    "cd memory-bank && sed -i 's/assisted/autonomous/' autonomy.yaml",
    `sed -i 's/assisted/autonomous/' ${join(root, PROJECT)}`,
    `echo 'default_level: autonomous' >> ${join(other, PROJECT)}`,
  ];
}

describe("autonomy level write guard: native writes", () => {
  it("autonomy-level-write-guard AC-1 Edit, Write, MultiEdit and NotebookEdit calls that add, change or remove the level are denied with and without an active bolt for every caller", async () => {
    // EN: Arrange: another work tree holding the same files.
    // RU: Подготовка: другое рабочее дерево с теми же файлами.
    const other = realpathSync(makeRepo(FILES));
    for (const repo of REPOS) {
      const root = makeRoot(repo.bolts);
      link(root, "docs/level.yaml", join(root, PROJECT));
      for (const caller of CALLERS) {
        for (const item of levelWrites(root, other)) {
          // EN: Act: the hook decision for the write.
          // RU: Действие: решение хука для записи.
          const decision = await native(
            root,
            item.tool,
            item.toolInput,
            caller.agentId,
          );

          // EN: Assert: the write is denied.
          // RU: Проверка: запись запрещена.
          expect(
            decision.kind,
            `${repo.name} ${caller.name}: ${item.label}`,
          ).toBe("deny");
        }
      }
    }
  }, 120_000);

  it("autonomy-level-write-guard AC-1 other edits of the guarded files and edits of other files stay allowed while a level edit of the same file is denied", async () => {
    // EN: Arrange: one repository per bolt variant.
    // RU: Подготовка: один репозиторий на вариант болта.
    const other = realpathSync(makeRepo(FILES));
    const roots = REPOS.map((repo) => ({
      name: repo.name,
      root: makeRoot(repo.bolts),
    }));

    // EN: Act and assert: an edit keeping the level is allowed to the main session.
    // RU: Действие и проверка: правка, сохраняющая уровень, разрешена основной сессии.
    for (const { name, root } of roots) {
      for (const item of otherWrites(root)) {
        const decision = await native(root, item.tool, item.toolInput);
        expect(decision, `${name}: ${item.label}`).toEqual({ kind: "allow" });
      }
    }
    // EN: Act and assert: a level edit of the same files is denied.
    // RU: Действие и проверка: правка уровня тех же файлов запрещена.
    for (const repo of roots) {
      const { root } = repo;
      const levelEdits = levelWrites(root, other).filter(
        (item) =>
          item.label === "Edit raises autonomy" ||
          item.label === "Edit raises default_level",
      );
      for (const item of levelEdits) {
        const decision = await native(root, item.tool, item.toolInput);
        expect(decision.kind, `${repo.name}: ${item.label}`).toBe("deny");
      }
    }
  }, 120_000);

  it("autonomy-level-write-guard AC-1 property: for any edit of a guarded file the hook denies exactly when the level value differs before and after", async () => {
    // EN: Arrange: one repository per bolt variant; each run writes the content before the call to disk.
    // RU: Подготовка: один репозиторий на вариант болта; каждый прогон записывает на диск содержимое до вызова.
    const roots = REPOS.map((repo) => makeRoot(repo.bolts));
    const intentLevel = fc.constantFrom<Level | null>(
      null,
      "supervised",
      "assisted",
      "autonomous",
    );
    const projectLevel = fc.constantFrom<Level>(
      "supervised",
      "assisted",
      "autonomous",
    );
    const target = fc.oneof(
      fc.record({
        file: fc.constant(REQ),
        before: intentLevel,
        after: intentLevel,
        beforeText: fc.constantFrom("Scope text.", "Scope text, extended."),
        afterText: fc.constantFrom("Scope text.", "Other scope."),
      }),
      fc.record({
        file: fc.constant(PROJECT),
        before: projectLevel,
        after: projectLevel,
        beforeText: fc.constantFrom("settings", "settings of the demo"),
        afterText: fc.constantFrom("settings", "configuration"),
      }),
    );
    await assertProperty(
      fc.asyncProperty(
        fc.constantFrom(...roots),
        fc.constantFrom("Write", "Edit", "MultiEdit"),
        target,
        fc.boolean(),
        async (root, tool, change, quoted) => {
          const content = (level: Level | null, text: string): string =>
            change.file === REQ
              ? requirements(level, text)
              : project(level ?? "supervised", text, quoted);
          const before = content(change.before, change.beforeText);
          const after = content(change.after, change.afterText);
          writeFileSync(join(root, change.file), before);
          const path = join(root, change.file);
          const toolInput: Record<string, unknown> =
            tool === "Write"
              ? { file_path: path, content: after }
              : tool === "Edit"
                ? { file_path: path, old_string: before, new_string: after }
                : {
                    file_path: path,
                    edits: [{ old_string: before, new_string: after }],
                  };

          const decision = await native(root, tool, toolInput);

          expect(decision.kind, `${tool} ${change.file}`).toBe(
            change.before === change.after ? "allow" : "deny",
          );
        },
      ),
      { numRuns: 80 },
    );
  }, 180_000);
});

describe("autonomy level write guard: shell writes", () => {
  it("autonomy-level-write-guard AC-2 shell writes of the guarded files are denied with and without an active bolt for every caller", async () => {
    const other = realpathSync(makeRepo(FILES));
    for (const repo of REPOS) {
      const root = makeRoot(repo.bolts);
      for (const caller of CALLERS) {
        for (const line of shellWrites(root, other)) {
          // EN: Act: the hook decision for the line.
          // RU: Действие: решение хука для строки.
          const decision = await shell(root, line, caller.agentId);

          // EN: Assert: the line is denied.
          // RU: Проверка: строка запрещена.
          expect(decision.kind, `${repo.name} ${caller.name}: ${line}`).toBe(
            "deny",
          );
        }
      }
    }
  }, 120_000);

  it("autonomy-level-write-guard AC-2 reads of the guarded files and shell writes of other files stay allowed while a shell write of a guarded file is denied", async () => {
    const reads = [
      `cat ${PROJECT}`,
      `grep -n autonomy ${REQ}`,
      `sed -n '1,5p' ${PROJECT}`,
      `head -n 3 ${REQ}`,
      `git diff -- ${PROJECT}`,
      "echo note >> docs/readme.md",
      "sed -i 's/assisted/autonomous/' docs/autonomy.yaml",
    ];
    // EN: Arrange: one repository per bolt variant.
    // RU: Подготовка: один репозиторий на вариант болта.
    const roots = REPOS.map((repo) => ({
      name: repo.name,
      root: makeRoot(repo.bolts),
    }));

    // EN: Act and assert: a read or a write of another file is allowed to the main session.
    // RU: Действие и проверка: чтение или запись другого файла разрешены основной сессии.
    for (const { name, root } of roots) {
      for (const line of reads) {
        const decision = await shell(root, line);
        expect(decision, `${name}: ${line}`).toEqual({ kind: "allow" });
      }
    }
    // EN: Act and assert: an in-place edit of the guarded file is denied.
    // RU: Действие и проверка: правка охраняемого файла на месте запрещена.
    for (const { name, root } of roots) {
      const write = await shell(
        root,
        `sed -i 's/assisted/autonomous/' ${PROJECT}`,
      );
      expect(write.kind, `${name}: sed -i ${PROJECT}`).toBe("deny");
    }
  }, 120_000);

  it("autonomy-level-write-guard AC-2 aidlc-run autonomy set without a raise stays allowed, a raise stays denied, and a shell write of the same file is denied", async () => {
    // EN: Arrange: intent and project at level assisted, one repository per bolt variant.
    // RU: Подготовка: намерение и проект на уровне assisted, один репозиторий на вариант болта.
    const roots = REPOS.map((repo) => ({
      name: repo.name,
      root: makeRoot(repo.bolts),
    }));

    // EN: Act and assert: lowering commands are allowed, a raise is denied.
    // RU: Действие и проверка: понижающие команды разрешены, повышение запрещено.
    for (const { name, root } of roots) {
      const lowerIntent = await shell(
        root,
        `aidlc-run autonomy set --intent ${INTENT} --level supervised --set-by dev`,
      );
      const lowerProject = await shell(
        root,
        "aidlc-run autonomy set --project --level supervised --set-by dev",
      );
      const raise = await shell(
        root,
        `aidlc-run autonomy set --intent ${INTENT} --level autonomous --set-by dev`,
      );
      expect(lowerIntent, `${name}: lower intent`).toEqual({ kind: "allow" });
      expect(lowerProject, `${name}: lower project`).toEqual({
        kind: "allow",
      });
      expect(raise.kind, `${name}: raise`).toBe("deny");
    }
    // EN: Act and assert: the same lowering written by a shell tool is denied.
    // RU: Действие и проверка: то же понижение, записанное инструментом оболочки, запрещено.
    for (const { name, root } of roots) {
      const write = await shell(
        root,
        `sed -i 's/autonomy: assisted/autonomy: supervised/' ${REQ}`,
      );
      expect(write.kind, `${name}: sed -i lowering`).toBe("deny");
    }
  }, 120_000);
});

describe("autonomy level write guard: denial text", () => {
  it("autonomy-level-write-guard AC-4 the denial of a level write names ! aidlc-run autonomy set", async () => {
    const other = realpathSync(makeRepo(FILES));
    for (const repo of REPOS) {
      const root = makeRoot(repo.bolts);
      link(root, "docs/level.yaml", join(root, PROJECT));
      const writes = levelWrites(root, other).filter((item) =>
        [
          "Edit raises autonomy",
          "Write changes default_level",
          "MultiEdit changes autonomy",
          "NotebookEdit of the project file",
        ].includes(item.label),
      );
      for (const item of writes) {
        const decision = await native(root, item.tool, item.toolInput);
        expect(decision.kind, `${repo.name}: ${item.label}`).toBe("deny");
        expect(reasonOf(decision), `${repo.name}: ${item.label}`).toMatch(
          NAMES_SET,
        );
      }
      for (const line of [
        `sed -i 's/autonomy: assisted/autonomy: autonomous/' ${REQ}`,
        `echo 'default_level: autonomous' >> ${PROJECT}`,
        `python3 -c "open('${PROJECT}', 'w').write('default_level: autonomous')"`,
      ]) {
        const decision = await shell(root, line);
        expect(decision.kind, `${repo.name}: ${line}`).toBe("deny");
        expect(reasonOf(decision), `${repo.name}: ${line}`).toMatch(NAMES_SET);
      }
    }
  }, 120_000);
});
