// EN: Validation of role outputs with the validator of the gate (integrations/specsmd/dist/gate/ledger/validate.js),
// EN: so that the calibration checks use exactly the rules `aidlc-gate ingest` and `tally` apply.
// RU: Проверка выходов ролей валидатором ворот (integrations/specsmd/dist/gate/ledger/validate.js), чтобы
// RU: проверки калибровки применяли ровно те правила, что `aidlc-gate ingest` и `tally`.
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
export const GATE_DIST = join(REPO_ROOT, 'integrations/specsmd/dist');

/**
 * EN: Imports the built validator module; fails with the build command when `dist/` is missing.
 * RU: Импортирует собранный модуль валидатора; при отсутствии `dist/` сообщает команду сборки.
 */
export async function loadValidator(dist = GATE_DIST) {
  const path = join(dist, 'gate/ledger/validate.js');
  if (!existsSync(path)) {
    throw new Error(`gate validator not built: ${path} is missing; run npm ci (or npm run build -w integrations/specsmd)`);
  }
  return import(pathToFileURL(path).href);
}

/**
 * EN: Marked JSON examples of a Markdown file: `<!-- example: <name> kind=<kind> schema=<id> -->` followed by a json fence.
 * RU: Размеченные JSON-примеры файла Markdown: `<!-- example: <name> kind=<kind> schema=<id> -->` и блок json.
 */
export function extractExamples(markdown) {
  const re = /<!-- example: (\S+) kind=(\S+) schema=(\S+) -->\s*```json\n([\s\S]*?)```/g;
  return [...markdown.matchAll(re)].map(([, name, kind, schema, body]) => ({
    name,
    kind,
    schema,
    json: JSON.parse(body),
  }));
}

/**
 * EN: Validates one findings report or verdict by its `schema` field; `context` is passed to the gate validator.
 * RU: Проверяет один отчет находок или вердикт по полю `schema`; `context` передается валидатору ворот.
 */
export function validateOutput(validator, raw, context = {}) {
  const schema = raw?.schema;
  if (schema === 'aidlc-findings/v1') return validator.validateReport(raw, context);
  if (schema === 'aidlc-verdict/v1') return validator.validateVerdict(raw, context);
  return { ok: false, issues: [{ path: '/schema', message: `unknown schema id ${JSON.stringify(schema)}` }] };
}
