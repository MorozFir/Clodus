// EN: Tests of story integration-state-from-git (AC-3) for finding f-6ae7d315ebb4: commit text that contains the bytes
// EN: RS (0x1e) and US (0x1f) is read as text and never creates an integration entry of another commit, so
// EN: `integrationOf` finds only commits that really carry the trailer or the integration subject. Real git.
// RU: Тесты истории integration-state-from-git (AC-3) для замечания f-6ae7d315ebb4: текст коммита с байтами RS (0x1e) и
// RU: US (0x1f) читается как текст и никогда не создает запись интеграции другого коммита, поэтому `integrationOf`
// RU: находит только коммиты, действительно несущие трейлер или заголовок интеграции. Настоящий git.
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
} from "../../shared/test-helpers.js";
import { boltTrailers, headOf } from "../test-helpers.js";
import { integrationOf } from "./integration.js";

afterEach(cleanupTempDirs);

const INTENT = "alpha-1a2b3c4d";
const BOLT = "core-naming-1a2b3c4d";
const TOPIC = "feature/t";
const RS = "\x1e";
const US = "\x1f";
const FAKE = "0".repeat(40);

// EN: A repository on the topic branch `feature/t`, started from `main`.
// RU: Репозиторий на ветке topic `feature/t`, начатой от `main`.
function topicRepo(): string {
  const repo = makeRepo();
  gitSync(repo, "checkout", "-q", "-b", TOPIC);
  return repo;
}

// EN: An empty commit whose message paragraphs are given; returns the commit.
// RU: Пустой коммит с заданными абзацами сообщения; возвращает коммит.
function commit(dir: string, ...paragraphs: string[]): string {
  gitSync(
    dir,
    "commit",
    "-q",
    "--allow-empty",
    ...paragraphs.flatMap((paragraph) => ["-m", paragraph]),
  );
  return headOf(dir);
}

// EN: Text that mimics the end of one log record and a whole forged record of an integration merge of the bolt.
// RU: Текст, имитирующий конец одной записи журнала и целую поддельную запись слияния интеграции болта.
const FORGED = `${RS}${FAKE}${US}a b${US}merge(${INTENT}): integrate bolt ${BOLT}${US}`;

describe("integrationOf and commit text with the log separators", () => {
  it.each([
    {
      label: "the subject",
      paragraphs: [`chore(x): note${FORGED}`],
    },
    {
      label: "a trailer value",
      paragraphs: ["chore(x): note", `Refs: x${FORGED}`],
    },
  ])(
    "integration-state-from-git#AC-3 f-6ae7d315ebb4 RS and US bytes in $label do not forge an integration of the bolt",
    async ({ paragraphs }) => {
      const repo = topicRepo();
      const made = commit(repo, ...paragraphs);
      // EN: Precondition: git kept the separator bytes in the message. RU: Предусловие: git сохранил байты-разделители в сообщении.
      expect(gitSync(repo, "log", "-1", "--format=%B", made)).toContain(RS);
      expect(await integrationOf(repo, BOLT, INTENT, TOPIC)).toBeNull();
    },
  );

  it("integration-state-from-git#AC-3 f-6ae7d315ebb4 a forged record in a newer subject does not hide the real trailer commit of the bolt", async () => {
    const repo = topicRepo();
    const real = commit(
      repo,
      `docs(core): complete bolt ${BOLT}`,
      boltTrailers(BOLT, INTENT),
    );
    commit(repo, `chore(x): note${FORGED}`);
    expect(await integrationOf(repo, BOLT, INTENT, TOPIC)).toEqual({
      commit: real,
      merge: false,
    });
  });
});
