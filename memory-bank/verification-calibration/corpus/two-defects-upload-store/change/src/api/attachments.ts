import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { ALLOWED_EXTENSIONS, type AttachmentConfig } from "./config.js";

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

export class UploadError extends Error {}

/**
 * EN: Stores an uploaded attachment under the page directory and returns its path relative to attachmentsDir.
 * RU: Сохраняет загруженное вложение в директории страницы и возвращает путь относительно attachmentsDir.
 */
export async function storeAttachment(
  config: AttachmentConfig,
  pageId: string,
  fileName: string,
  bytes: Uint8Array,
): Promise<string> {
  const ext = path.extname(fileName).slice(1).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new UploadError(`file type .${ext} is not allowed`);
  }
  if (bytes.length > MAX_ATTACHMENT_BYTES) {
    throw new UploadError(`file is larger than ${MAX_ATTACHMENT_BYTES} bytes`);
  }
  if (!/^[a-z0-9-]+$/.test(pageId)) {
    throw new UploadError(`invalid page id ${pageId}`);
  }
  const dir = path.join(config.attachmentsDir, pageId);
  const target = path.join(dir, fileName);
  await mkdir(dir, { recursive: true });
  await writeFile(target, bytes);
  return path.relative(config.attachmentsDir, target);
}
