// EN: Tests of story integration-state-from-git (EC-5) for finding f-41f33fe8220b: the history walk depends only on the
// EN: repository history, not on the log display configuration of the developer. With `log.showSignature = true` git
// EN: log prints the verification lines of every signed commit on stdout; an intact repository with signed commits must
// EN: still answer `integrationOf` and `status` from the trailer commit. Signing is hermetic: a fresh ed25519 key made
// EN: by ssh-keygen in a temporary directory, `gpg.format = ssh` and an allowed signers file in the repository config,
// EN: so git log prints a real "Good \"git\" signature ..." line without any keyring or agent of the host.
// RU: Тесты истории integration-state-from-git (EC-5) для замечания f-41f33fe8220b: обход истории зависит только от
// RU: истории репозитория, а не от настроек отображения журнала у разработчика. При `log.showSignature = true` git log
// RU: печатает строки проверки каждого подписанного коммита в stdout; целый репозиторий с подписанными коммитами все
// RU: равно должен отвечать `integrationOf` и `status` по коммиту с трейлером. Подпись герметична: новый ключ ed25519,
// RU: созданный ssh-keygen во временном каталоге, `gpg.format = ssh` и файл разрешенных подписантов в конфигурации
// RU: репозитория, поэтому git log печатает настоящую строку "Good \"git\" signature ..." без связки ключей и агента хоста.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  makeRepo,
  makeTempDir,
} from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  boltFileOf,
  boltTrailers,
  completeIsolatedBolt,
  headOf,
  makeTopicEnv,
  parseSingleJson,
  plannedBoltMd,
  runGitCli,
  trailerMerge,
} from "../test-helpers.js";
import { integrationOf } from "./integration.js";

afterEach(cleanupTempDirs);

const INTENT = "alpha-1a2b3c4d";
const BOLT = "core-naming-1a2b3c4d";
const MERGED = "core-merged-1a2b3c4d";
const SIGNER = "test@example.invalid";

// EN: Makes a fresh ssh signing key and configures `repo` to sign with it, verify it and show signatures in git log;
// EN: returns the private key path.
// RU: Создает новый ключ подписи ssh и настраивает `repo` подписывать им, проверять его и показывать подписи в git log;
// RU: возвращает путь закрытого ключа.
function signingRepoConfig(repo: string): string {
  const dir = makeTempDir("aidlc-sshkey-");
  const key = join(dir, "key");
  execFileSync(
    "ssh-keygen",
    ["-q", "-t", "ed25519", "-N", "", "-C", SIGNER, "-f", key],
    {
      stdio: "ignore",
    },
  );
  const allowed = join(dir, "allowed_signers");
  writeFileSync(allowed, `${SIGNER} ${readFileSync(`${key}.pub`, "utf8")}`);
  gitSync(repo, "config", "gpg.format", "ssh");
  gitSync(repo, "config", "user.signingkey", key);
  gitSync(repo, "config", "gpg.ssh.allowedSignersFile", allowed);
  gitSync(repo, "config", "log.showSignature", "true");
  return key;
}

// EN: An empty signed commit with the given message paragraphs; returns the commit.
// RU: Пустой подписанный коммит с заданными абзацами сообщения; возвращает коммит.
function signedCommit(dir: string, ...paragraphs: string[]): string {
  gitSync(
    dir,
    "commit",
    "-q",
    "--allow-empty",
    "-S",
    ...paragraphs.flatMap((paragraph) => ["-m", paragraph]),
  );
  return headOf(dir);
}

describe("history walk and log.showSignature", () => {
  it("integration-state-from-git#EC-5 f-41f33fe8220b with log.showSignature true and signed commits integrationOf finds the trailer commit of the bolt", async () => {
    const repo = makeRepo();
    signingRepoConfig(repo);
    const real = signedCommit(
      repo,
      `docs(core): complete bolt ${BOLT}`,
      boltTrailers(BOLT, INTENT),
    );
    signedCommit(repo, "chore(core): signed note");
    // EN: Precondition: git log of this repository prints a verification line on stdout ahead of the records.
    // RU: Предусловие: git log этого репозитория печатает строку проверки в stdout перед записями.
    expect(gitSync(repo, "log", "-1", "--format=%H")).toMatch(
      /^Good "git" signature for test@example\.invalid/m,
    );
    // EN: A refusal is kept as the received value, so the walk failing is an assertion failure on the result.
    // RU: Отказ сохраняется как полученное значение, поэтому сбой обхода - это провал проверки результата.
    const found = await integrationOf(repo, BOLT, INTENT, "main").catch(
      (error: unknown) => error,
    );
    expect(found).toEqual({ commit: real, merge: false });
  });

  it("integration-state-from-git#EC-5 f-41f33fe8220b with log.showSignature true and a signed commit on the topic status reports the merged bolt as integrated with its merge commit and no warning", async () => {
    const env = makeTopicEnv({
      files: { [boltFileOf(MERGED)]: plannedBoltMd(MERGED) },
    });
    const bolt = await completeIsolatedBolt(env, MERGED, { keepLog: false });
    const merge = trailerMerge(env.topicDir, bolt.branch, MERGED);
    gitSync(env.repo, "worktree", "remove", "--force", bolt.dir);
    gitSync(env.repo, "branch", "-D", bolt.branch);
    signingRepoConfig(env.repo);
    signedCommit(env.topicDir, "chore(core): signed note");
    const run = await runGitCli(
      env.topicDir,
      ["status", "--intent", INTENT_ID, "--json"],
      {},
      env.deps,
    );
    expect(run.code, run.err).toBe(0);
    const result = (parseSingleJson(run.out)["result"] ?? {}) as {
      intents?: { bolts: { bolt: string; state: string }[] }[];
      warnings?: string[];
    };
    const entry = result.intents?.[0]?.bolts.find(
      (item) => item.bolt === MERGED,
    );
    expect(entry).toMatchObject({ state: "integrated", merge_commit: merge });
    expect(
      (result.warnings ?? []).filter((text) => text.includes(MERGED)),
    ).toEqual([]);
  });
});
