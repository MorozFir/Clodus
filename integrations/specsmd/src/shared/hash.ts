import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";

// EN: SHA-256 helpers that always work on bytes.
// RU: Функции SHA-256, всегда работающие с байтами.

/**
 * EN: SHA-256 of text (UTF-8) or bytes as lowercase hex.
 * RU: SHA-256 текста (UTF-8) или байтов в виде hex в нижнем регистре.
 */
export function sha256Hex(data: string | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

/**
 * EN: SHA-256 of a file, streamed.
 * RU: SHA-256 файла, потоковое чтение.
 */
export async function sha256File(path: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) {
    hash.update(chunk as Buffer);
  }
  return hash.digest("hex");
}

/**
 * EN: First `length` characters of a hex digest (default 12).
 * RU: Первые `length` символов hex-дайджеста (по умолчанию 12).
 */
export function shortId(hex: string, length = 12): string {
  if (!Number.isInteger(length) || length < 1 || length > 64) {
    throw new RangeError("length must be an integer between 1 and 64");
  }
  return hex.slice(0, length);
}

/**
 * EN: SHA-256 of parts joined with a separator.
 * RU: SHA-256 частей, соединенных разделителем.
 */
export function sha256Parts(parts: readonly string[], separator = "|"): string {
  return sha256Hex(parts.join(separator));
}
