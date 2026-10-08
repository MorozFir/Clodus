import { readFileSync } from 'node:fs';

export function summarize(scores) {
  const total = scores.reduce((sum, s) => sum + s.points, 0);
  const mean = Math.round((total / scores.length) * 100) / 100;
  const top = [...scores].sort((a, b) => b.points - a.points)[0];
  return { count: scores.length, mean, top: top.player };
}

export function formatSummary(summary) {
  return `n=${summary.count} mean=${summary.mean.toFixed(2)} top=${summary.top}`;
}
