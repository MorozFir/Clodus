// EN: The criteria list of `vc-01-plan.md`: references `<story>#AC-<n>` and `<story>#EC-<n>` under `## Criteria`.
// RU: Список критериев `vc-01-plan.md`: ссылки `<story>#AC-<n>` и `<story>#EC-<n>` в разделе `## Criteria`.

const HEADING = /^##[ \t]+Criteria[ \t]*$/;
const NEXT_SECTION = /^##[ \t]+\S/;
const ITEM = /^[ \t]*[-*][ \t]+`([A-Za-z0-9][A-Za-z0-9._-]*#(?:AC|EC)-[0-9]+)`/;

/**
 * EN: Sorted unique criterion references of the `## Criteria` section (its `###` subsections included, the next `##`
 * EN: heading ends it). Only bullet items that start with a reference in backticks count; lines such as
 * EN: "Edge cases: `none`" and references in other sections do not.
 * RU: Отсортированные уникальные ссылки на критерии раздела `## Criteria` (подразделы `###` входят, следующий заголовок
 * RU: `##` завершает его). Учитываются только элементы списка, начинающиеся со ссылки в обратных кавычках; строки вида
 * RU: "Edge cases: `none`" и ссылки в других разделах не учитываются.
 */
export function extractPlanCriteria(markdown: string): string[] {
  const refs = new Set<string>();
  let inside = false;
  for (const line of markdown.split(/\r?\n/)) {
    if (HEADING.test(line)) {
      inside = true;
    } else if (NEXT_SECTION.test(line)) {
      inside = false;
    } else if (inside) {
      const match = ITEM.exec(line);
      if (match?.[1] !== undefined) {
        refs.add(match[1]);
      }
    }
  }
  return [...refs].sort();
}
