import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { AidlcError } from "../../shared/errors.js";
import { RefusedError } from "../../autonomy/errors.js";

// EN: Exact-byte binding of a presented artifact.
// RU: Привязка точных байтов представленного артефакта.
export interface ArtifactDigest {
  readonly algorithm: "sha256";
  readonly value: string;
  readonly subject: { readonly kind: "artifact"; readonly path: string };
}

// EN: Validates explicit bindings without treating malformed values as legacy absence.
// RU: Проверяет явные привязки, не принимая некорректные значения за отсутствие.
export function isArtifactDigest(value: unknown): value is ArtifactDigest {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return false;
  const record = value as Record<string, unknown>;
  const subject = record["subject"];
  if (typeof subject !== "object" || subject === null || Array.isArray(subject))
    return false;
  const target = subject as Record<string, unknown>;
  return (
    record["algorithm"] === "sha256" &&
    typeof record["value"] === "string" &&
    /^[0-9a-f]{64}$/.test(record["value"]) &&
    target["kind"] === "artifact" &&
    typeof target["path"] === "string" &&
    isAbsolute(target["path"])
  );
}

// EN: Opens without blocking on special files and hashes only a regular descriptor.
// RU: Открывает без блокировки на специальных файлах и хеширует только регулярный дескриптор.
export async function artifactDigest(path: string): Promise<ArtifactDigest> {
  try {
    const file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK);
    try {
      if (!(await file.stat()).isFile())
        throw new RefusedError(`artifact ${path} is not a regular file`);
      const value = createHash("sha256")
        .update(await file.readFile())
        .digest("hex");
      return {
        algorithm: "sha256",
        value,
        subject: { kind: "artifact", path },
      };
    } finally {
      await file.close();
    }
  } catch (cause) {
    throw new AidlcError(
      "artifact-binding",
      `cannot read regular artifact ${path}`,
      { cause, exitCode: 3 },
    );
  }
}

// EN: Compares current bytes with the retained presentation value.
// RU: Сравнивает текущие байты с сохраненным значением представления.
export async function verifyArtifact(digest: ArtifactDigest): Promise<void> {
  if ((await artifactDigest(digest.subject.path)).value !== digest.value) {
    throw new RefusedError(
      `artifact ${digest.subject.path} changed since presentation`,
    );
  }
}

// EN: Preserves legacy absence and checks both subject identity and current bytes.
// RU: Сохраняет прежнее отсутствие привязки и проверяет объект и текущие байты.
export async function verifyQuestionArtifact(question: {
  readonly details?: string;
  readonly digest?: ArtifactDigest;
}): Promise<void> {
  if (!("digest" in question)) return;
  if (
    !isArtifactDigest(question.digest) ||
    question.details !== question.digest.subject.path
  ) {
    throw new RefusedError(
      `invalid artifact binding for ${question.details ?? "question"}`,
    );
  }
  await verifyArtifact(question.digest);
}
