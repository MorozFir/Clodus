// EN: Secret rules shared with the Go outbound guard (`internal/research/guard/secret-rules.json`).
// RU: Правила секретов, общие с исходящим охранником Go (`internal/research/guard/secret-rules.json`).

const SCHEMA = "secret-rules/v1";
const RULE_KEYS = new Set(["id", "pattern", "flags", "accept"]);
// EN: Go `\s` is ASCII only; JavaScript `\s` also matches Unicode spaces.
// RU: `\s` в Go только ASCII; `\s` в JavaScript совпадает и с пробелами Unicode.
const GO_SPACE = "\\t\\n\\f\\r ";

/**
 * EN: Portable secret rule in the shared catalog.
 * RU: Переносимое правило секрета из общего каталога.
 */
export interface SecretRule {
  readonly id: string;
  readonly pattern: string;
  readonly flags?: string;
  readonly accept?: "mixed-value";
}

/**
 * EN: One match of a rule: the rule id and the offset of the match in the text.
 * RU: Одно совпадение правила: id правила и смещение совпадения в тексте.
 */
export interface SecretMatch {
  readonly rule: string;
  readonly index: number;
}

const compiled = new WeakMap<SecretRule, RegExp>();

// EN: Rewrites the constructs of the catalog syntax whose meaning differs between RE2 and JavaScript.
// RU: Переписывает конструкции синтаксиса каталога, смысл которых различается в RE2 и JavaScript.
function toJavaScript(pattern: string): string {
  let inClass = false;
  return pattern.replace(/\\[\s\S]|[[\].]/g, (token) => {
    if (token === "\\s") {
      return inClass ? GO_SPACE : `[${GO_SPACE}]`;
    }
    if (token === "[") {
      inClass = true;
    } else if (token === "]") {
      inClass = false;
    } else if (token === "." && !inClass) {
      return "[^\\n]";
    }
    return token;
  });
}

function expression(rule: SecretRule): RegExp {
  let found = compiled.get(rule);
  if (found === undefined) {
    found = new RegExp(
      toJavaScript(rule.pattern),
      `gu${rule.flags === "i" ? "i" : ""}`,
    );
    compiled.set(rule, found);
  }
  return found;
}

function isMapping(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseRule(value: unknown, index: number): SecretRule {
  const where = `secret rule catalog: rules[${String(index)}]`;
  if (
    !isMapping(value) ||
    Object.keys(value).some((key) => !RULE_KEYS.has(key))
  ) {
    throw new Error(
      `${where}: expected a mapping of id, pattern, flags, accept`,
    );
  }
  const { id, pattern, flags = "", accept = "" } = value;
  if (
    typeof id !== "string" ||
    typeof pattern !== "string" ||
    !id ||
    !pattern
  ) {
    throw new Error(`${where}: id and pattern are required`);
  }
  if (flags !== "" && flags !== "i") {
    throw new Error(`${where}: unsupported flags`);
  }
  if (accept !== "" && accept !== "mixed-value") {
    throw new Error(`${where}: unknown accept predicate`);
  }
  const rule: SecretRule = {
    id,
    pattern,
    ...(flags === "" ? {} : { flags }),
    ...(accept === "" ? {} : { accept }),
  };
  expression(rule);
  return rule;
}

/**
 * EN: Loads portable rules from versioned catalog text; throws on any invalid entry.
 * RU: Загружает переносимые правила из текста версионированного каталога; на любой некорректной записи бросает ошибку.
 */
export function loadSecretRules(data: string): readonly SecretRule[] {
  const catalog: unknown = JSON.parse(data);
  if (!isMapping(catalog) || catalog["schema"] !== SCHEMA) {
    throw new Error(`secret rule catalog: schema must be ${SCHEMA}`);
  }
  const entries = catalog["rules"];
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error("secret rule catalog: no rules");
  }
  const rules = entries.map(parseRule);
  if (new Set(rules.map((rule) => rule.id)).size !== rules.length) {
    throw new Error("secret rule catalog: duplicate id");
  }
  return rules;
}

const accepted = (rule: SecretRule, value: string): boolean =>
  rule.accept !== "mixed-value" ||
  (/\p{L}/u.test(value) && /\p{Nd}/u.test(value));

/**
 * EN: All accepted matches, grouped by rule in catalog order.
 * RU: Все принятые совпадения, сгруппированные по правилам в порядке каталога.
 */
export function findSecrets(
  text: string,
  rules: readonly SecretRule[],
): SecretMatch[] {
  const matches: SecretMatch[] = [];
  for (const rule of rules) {
    for (const match of text.matchAll(expression(rule))) {
      if (accepted(rule, match.groups?.["secret"] ?? match[0])) {
        matches.push({ rule: rule.id, index: match.index });
      }
    }
  }
  return matches;
}

/**
 * EN: Returns the first matching rule id, or undefined for harmless text.
 * RU: Возвращает идентификатор первого совпавшего правила либо undefined для безопасного текста.
 */
export function scanSecretText(
  text: string,
  rules: readonly SecretRule[],
): string | undefined {
  return findSecrets(text, rules)[0]?.rule;
}
