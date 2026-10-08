import { readFile } from "node:fs/promises";
import { Document, isMap, parseDocument } from "yaml";
import { EncodingError, FrontmatterError } from "./errors.js";
import { writeAtomic } from "./fs-atomic.js";

// EN: Markdown YAML frontmatter that preserves body bytes, key order and comments.
// EN: The original header text is re-emitted verbatim until a field is changed.
// RU: YAML-frontmatter Markdown с сохранением байтов тела, порядка ключей и комментариев.
// RU: Исходный текст заголовка выводится без изменений, пока поле не изменено.

const BOM = Buffer.from([0xef, 0xbb, 0xbf]);

export interface ParseOptions {
  readonly file?: string;
  readonly allowMissing?: boolean;
}

function lineEnd(buffer: Buffer, from: number): { text: string; next: number } {
  let end = buffer.indexOf(0x0a, from);
  const next = end === -1 ? buffer.length : end + 1;
  if (end === -1) {
    end = buffer.length;
  }
  let text = buffer.toString("utf8", from, end);
  if (text.endsWith("\r")) {
    text = text.slice(0, -1);
  }
  return { text, next };
}

export class FrontmatterDocument {
  /** EN: Body bytes after the closing delimiter. RU: Байты тела после закрывающего разделителя. */
  readonly body: Buffer;
  readonly hasFrontmatter: boolean;
  private readonly prefix: Buffer;
  private readonly eol: string;
  private rawHeader: string | undefined;
  private readonly yamlDocument: Document;
  private dirty = false;

  private constructor(init: {
    prefix: Buffer;
    body: Buffer;
    rawHeader: string | undefined;
    eol: string;
    yamlDocument: Document;
    hasFrontmatter: boolean;
  }) {
    this.prefix = init.prefix;
    this.body = init.body;
    this.rawHeader = init.rawHeader;
    this.eol = init.eol;
    this.yamlDocument = init.yamlDocument;
    this.hasFrontmatter = init.hasFrontmatter;
  }

  /**
   * EN: Parses bytes or text; throws `EncodingError` for invalid UTF-8 and `FrontmatterError` for bad headers.
   * RU: Разбирает байты или текст; `EncodingError` для неверного UTF-8, `FrontmatterError` для плохого заголовка.
   */
  static parse(
    input: Uint8Array | string,
    options: ParseOptions = {},
  ): FrontmatterDocument {
    const bytes =
      typeof input === "string"
        ? Buffer.from(input, "utf8")
        : Buffer.from(input);
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch (error) {
      throw new EncodingError(options.file, { cause: error });
    }
    const location = (line: number): { file?: string; line: number } =>
      options.file === undefined ? { line } : { file: options.file, line };
    const prefix = bytes.subarray(0, 3).equals(BOM) ? BOM : Buffer.alloc(0);
    const start = prefix.length;
    const first = lineEnd(bytes, start);
    if (first.text !== "---") {
      if (options.allowMissing === true) {
        return new FrontmatterDocument({
          prefix,
          body: bytes.subarray(start),
          rawHeader: undefined,
          eol: "\n",
          yamlDocument: new Document({}),
          hasFrontmatter: false,
        });
      }
      throw new FrontmatterError(
        "frontmatter is missing: the file must start with ---",
        location(1),
      );
    }
    const eol = bytes.toString("utf8", start, first.next).endsWith("\r\n")
      ? "\r\n"
      : "\n";
    let cursor = first.next;
    let closed = false;
    let bodyStart = bytes.length;
    while (cursor < bytes.length) {
      const line = lineEnd(bytes, cursor);
      if (line.text === "---" || line.text === "...") {
        closed = true;
        bodyStart = line.next;
        break;
      }
      cursor = line.next;
    }
    if (!closed) {
      throw new FrontmatterError(
        "frontmatter is not terminated by a closing ---",
        location(1),
      );
    }
    const rawHeader = bytes.toString("utf8", first.next, cursor);
    const yamlDocument = parseDocument(rawHeader, { uniqueKeys: true });
    const problem = yamlDocument.errors[0];
    if (problem !== undefined) {
      const yamlLine = problem.linePos?.[0].line ?? 1;
      throw new FrontmatterError(
        (problem.message.split("\n")[0] ?? "invalid YAML").replace(
          / at line \d+, column \d+:?$/,
          "",
        ),
        location(yamlLine + 1),
        {
          cause: problem,
        },
      );
    }
    if (yamlDocument.contents !== null && !isMap(yamlDocument.contents)) {
      throw new FrontmatterError(
        "frontmatter must be a YAML mapping",
        location(2),
      );
    }
    return new FrontmatterDocument({
      prefix,
      body: bytes.subarray(bodyStart),
      rawHeader,
      eol,
      yamlDocument:
        yamlDocument.contents === null ? new Document({}) : yamlDocument,
      hasFrontmatter: true,
    });
  }

  /** EN: Plain copy of the data. RU: Обычная копия данных. */
  get data(): Record<string, unknown> {
    return (this.yamlDocument.toJS() ?? {}) as Record<string, unknown>;
  }

  /** EN: Top-level keys in file order. RU: Ключи верхнего уровня в порядке файла. */
  get keys(): string[] {
    const contents = this.yamlDocument.contents;
    return isMap(contents)
      ? contents.items.map((pair) =>
          String((pair.key as { value?: unknown }).value ?? pair.key),
        )
      : [];
  }

  has(key: string): boolean {
    return this.yamlDocument.has(key);
  }

  get(key: string): unknown {
    return (this.yamlDocument.toJS() as Record<string, unknown> | null)?.[key];
  }

  /** EN: Sets a field; existing keys keep their position. RU: Задает поле; существующие ключи сохраняют позицию. */
  set(key: string, value: unknown): void {
    this.yamlDocument.set(key, value);
    this.dirty = true;
  }

  delete(key: string): void {
    this.yamlDocument.delete(key);
    this.dirty = true;
  }

  /**
   * EN: Serialized file: identical to the input when no field was changed.
   * RU: Сериализованный файл: совпадает с исходным, если поля не менялись.
   */
  toBytes(): Buffer {
    let header: string;
    if (!this.dirty && this.rawHeader !== undefined) {
      header = this.rawHeader;
    } else {
      const yamlText =
        this.keys.length === 0
          ? ""
          : this.yamlDocument.toString({ lineWidth: 0 });
      header =
        this.eol === "\r\n" ? yamlText.replace(/\r?\n/g, "\r\n") : yamlText;
    }
    if (!this.hasFrontmatter && !this.dirty) {
      return Buffer.concat([this.prefix, this.body]);
    }
    return Buffer.concat([
      this.prefix,
      Buffer.from(`---${this.eol}${header}---${this.eol}`, "utf8"),
      this.body,
    ]);
  }
}

/**
 * EN: Reads and parses a file; errors carry the path.
 * RU: Читает и разбирает файл; ошибки содержат путь.
 */
export async function readFrontmatter(
  path: string,
  options: Omit<ParseOptions, "file"> = {},
): Promise<FrontmatterDocument> {
  return FrontmatterDocument.parse(await readFile(path), {
    ...options,
    file: path,
  });
}

/**
 * EN: Writes the document atomically.
 * RU: Атомарно записывает документ.
 */
export async function writeFrontmatter(
  path: string,
  document: FrontmatterDocument,
): Promise<void> {
  await writeAtomic(path, document.toBytes());
}
