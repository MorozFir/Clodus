// EN: Data-driven mapping of pristine paths to target paths (design 3.3).
// EN: `{name}` matches one path segment, `{path}` matches any depth; the first matching rule wins.
// RU: Управляемое данными отображение путей pristine в целевые пути (дизайн 3.3).
// RU: `{name}` соответствует одному сегменту пути, `{path}` - любой глубине; побеждает первое подходящее правило.

export interface MappingRule {
  readonly from: string;
  readonly to: readonly string[];
}

export interface MappingResult {
  /** EN: Target path -> source path. RU: Целевой путь -> исходный путь. */
  readonly targets: ReadonlyMap<string, string>;
  /** EN: Sources that no rule maps. RU: Источники, которые не отображает ни одно правило. */
  readonly unmapped: readonly string[];
  /** EN: Targets produced by more than one source. RU: Цели, получаемые более чем из одного источника. */
  readonly collisions: readonly {
    readonly target: string;
    readonly sources: readonly string[];
  }[];
}

const PLACEHOLDER = /\{([A-Za-z_][A-Za-z0-9_]*)\}/g;

interface CompiledRule {
  readonly regex: RegExp;
  readonly names: readonly string[];
  readonly rule: MappingRule;
}

const compiled = new WeakMap<MappingRule, CompiledRule>();

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function compile(rule: MappingRule): CompiledRule {
  const cached = compiled.get(rule);
  if (cached !== undefined) {
    return cached;
  }
  const names: string[] = [];
  let source = "";
  let last = 0;
  for (const match of rule.from.matchAll(PLACEHOLDER)) {
    const name = match[1] ?? "";
    source += escapeRegExp(rule.from.slice(last, match.index));
    source += name === "path" ? "(.+)" : "([^/]+)";
    names.push(name);
    last = match.index + match[0].length;
  }
  source += escapeRegExp(rule.from.slice(last));
  const result = { regex: new RegExp(`^${source}$`, "s"), names, rule };
  compiled.set(rule, result);
  return result;
}

/**
 * EN: Target paths of a source path, or undefined when no rule matches.
 * RU: Целевые пути для исходного пути или undefined, если ни одно правило не подошло.
 */
export function mapSource(
  rules: readonly MappingRule[],
  source: string,
): string[] | undefined {
  for (const rule of rules) {
    const { regex, names } = compile(rule);
    const match = regex.exec(source);
    if (match === null) {
      continue;
    }
    const values = new Map(names.map((name, i) => [name, match[i + 1] ?? ""]));
    return rule.to.map((template) =>
      template.replace(
        PLACEHOLDER,
        (_all, name: string) => values.get(name) ?? "",
      ),
    );
  }
  return undefined;
}

/**
 * EN: Maps every source; reports unmapped sources and targets produced by several sources.
 * RU: Отображает все источники; сообщает о неотображенных источниках и целях из нескольких источников.
 */
export function mapSources(
  rules: readonly MappingRule[],
  sources: Iterable<string>,
): MappingResult {
  const targets = new Map<string, string>();
  const unmapped: string[] = [];
  const owners = new Map<string, string[]>();
  for (const source of sources) {
    const mapped = mapSource(rules, source);
    if (mapped === undefined) {
      unmapped.push(source);
      continue;
    }
    for (const target of mapped) {
      const list = owners.get(target) ?? [];
      list.push(source);
      owners.set(target, list);
      if (!targets.has(target)) {
        targets.set(target, source);
      }
    }
  }
  const collisions = [...owners.entries()]
    .filter(([, list]) => list.length > 1)
    .map(([target, list]) => ({ target, sources: list }));
  return { targets, unmapped, collisions };
}

/**
 * EN: Static problems of a rule list (empty list when valid).
 * RU: Статические проблемы списка правил (пустой список, если правила корректны).
 */
export function validateRules(rules: readonly MappingRule[]): string[] {
  const problems: string[] = [];
  rules.forEach((rule, index) => {
    const label = `mapping[${String(index)}]`;
    const names = new Set(compile(rule).names);
    if (rule.to.length === 0) {
      problems.push(`${label}: "to" must list at least one target`);
    }
    for (const template of rule.to) {
      for (const match of template.matchAll(PLACEHOLDER)) {
        if (!names.has(match[1] ?? "")) {
          problems.push(
            `${label}: placeholder ${match[0]} of "${template}" is not defined by "from"`,
          );
        }
      }
      if (template.startsWith("/") || template.split("/").includes("..")) {
        problems.push(
          `${label}: target "${template}" must be a relative path without ".."`,
        );
      }
    }
  });
  return problems;
}
