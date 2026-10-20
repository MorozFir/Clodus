import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { UsageError } from "../../shared/errors.js";
import { FrontmatterDocument } from "../../shared/frontmatter.js";
import { RefusalError } from "../errors.js";

// EN: Id formats of intents, units, bolts and stories: validation, generation and parsing.
// RU: Форматы идентификаторов интентов, юнитов, болтов и историй: проверка, генерация и разбор.

const IDENTIFIER = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ORDINAL_PREFIX = /^[0-9]+-/;
const HASHED = /^(.+)-([0-9a-f]{8})$/;
const SLUG_RULE =
  "slug rule: lowercase kebab-case ^[a-z0-9]+(-[a-z0-9]+)*$ without ordinal prefix";

/**
 * EN: Parsed intent id: slug and hash, or a legacy id without hash.
 * RU: Разобранный идентификатор интента: slug и хеш либо устаревший идентификатор без хеша.
 */
export type ParsedIntentId =
  { readonly slug: string; readonly hash: string } | { readonly legacy: true };

/**
 * EN: Source of random bytes, same contract as `crypto.randomBytes`.
 * RU: Источник случайных байтов с контрактом `crypto.randomBytes`.
 */
export type RandomBytes = (size: number) => Uint8Array;

export interface NewBoltIdOptions {
  readonly root: string;
  readonly intent: string;
  readonly unit: string;
  readonly slug: string;
}

/**
 * EN: Checks the shape of an existing id (kebab-case, no `/`, `..`, spaces or leading `-`); throws a usage error
 * EN: (exit 2) that names `label` otherwise. Ordinal prefixes of legacy ids are accepted here.
 * RU: Проверяет форму существующего идентификатора (kebab-case, без `/`, `..`, пробелов и ведущего `-`); иначе
 * RU: бросает ошибку использования (код 2) с названием `label`. Порядковые префиксы устаревших id здесь допустимы.
 */
export function assertIdentifier(value: string, label: string): string {
  if (!IDENTIFIER.test(value)) {
    throw new UsageError(
      `invalid ${label} "${value}": must follow the ${SLUG_RULE}`,
    );
  }
  return value;
}

/**
 * EN: Returns the slug unchanged when it is valid; throws a usage error (exit 2) naming the slug rule otherwise.
 * RU: Возвращает slug без изменений, если он корректен; иначе бросает ошибку использования (код 2) с названием правила.
 */
export function validateSlug(slug: string, label = "slug"): string {
  assertIdentifier(slug, label);
  if (ORDINAL_PREFIX.test(slug)) {
    throw new UsageError(
      `invalid ${label} "${slug}": ordinal prefixes are not allowed by the ${SLUG_RULE}`,
    );
  }
  return slug;
}

/**
 * EN: New intent id `<slug>-<8 lowercase hex>` from 4 random bytes.
 * RU: Новый идентификатор интента `<slug>-<8 строчных hex>` из 4 случайных байтов.
 */
export function newIntentId(
  slug: string,
  random: RandomBytes = randomBytes,
): string {
  validateSlug(slug);
  if (HASHED.test(slug)) {
    throw new UsageError(
      `invalid slug "${slug}": it already ends with an 8-hex hash; the ${SLUG_RULE}`,
    );
  }
  const hash = Buffer.from(random(4)).toString("hex");
  return `${slug}-${hash}`;
}

/**
 * EN: Splits an intent id into slug and hash; an id without hash is legacy.
 * RU: Разделяет идентификатор интента на slug и хеш; идентификатор без хеша - устаревший.
 */
export function parseIntentId(id: string): ParsedIntentId {
  assertIdentifier(id, "intent id");
  const match = HASHED.exec(id);
  if (match?.[1] === undefined || match[2] === undefined) {
    return { legacy: true };
  }
  return { slug: match[1], hash: match[2] };
}

async function readIntentKey(root: string, intent: string): Promise<string> {
  const file = join(root, "memory-bank", "intents", intent, "requirements.md");
  let bytes: Buffer;
  try {
    bytes = await readFile(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new RefusalError(
        `intent ${intent} not found: ${file} does not exist`,
        { cause: error },
      );
    }
    throw error;
  }
  try {
    const key = FrontmatterDocument.parse(bytes, { file }).get("intent");
    return typeof key === "string" ? key : "";
  } catch (error) {
    throw new RefusalError(`intent ${intent}: cannot read ${file}`, {
      cause: error,
    });
  }
}

/**
 * EN: New bolt id `<unit>-<slug>-<intent hash>`; the hash is read from the intent artifacts.
 * RU: Новый идентификатор болта `<unit>-<slug>-<хеш интента>`; хеш читается из артефактов интента.
 */
export async function newBoltId(options: NewBoltIdOptions): Promise<string> {
  assertIdentifier(options.intent, "intent id");
  validateSlug(options.unit, "unit slug");
  validateSlug(options.slug, "bolt slug");
  const parsed = parseIntentId(options.intent);
  if ("legacy" in parsed) {
    throw new RefusalError(
      `intent ${options.intent} is a legacy intent without hash: bolts of legacy intents keep the legacy format and are not generated`,
    );
  }
  const key = await readIntentKey(options.root, options.intent);
  if (key !== options.intent) {
    throw new RefusalError(
      `intent ${options.intent}: the intent key of requirements.md is "${key}", the hash must match the directory name`,
    );
  }
  return `${options.unit}-${options.slug}-${parsed.hash}`;
}

/**
 * EN: Bolt segment of a construction branch: the bolt id without the intent hash; bolts of legacy intents keep the full id.
 * RU: Сегмент болта в ветке construction: идентификатор болта без хеша интента; болты устаревших интентов сохраняют полный идентификатор.
 */
export function boltSegment(boltId: string, intentId: string): string {
  const parsed = parseIntentId(intentId);
  if ("legacy" in parsed) {
    return boltId;
  }
  const suffix = `-${parsed.hash}`;
  return boltId.endsWith(suffix) && boltId.length > suffix.length
    ? boltId.slice(0, -suffix.length)
    : boltId;
}
