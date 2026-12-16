import type { CheckResult, Score, Status } from './types.ts';

// A pass counts 1, a warning half, a failure nothing. Info and skipped checks don't count.
export function scoreOf(checks: CheckResult[]): Score {
  const counts: Record<Status, number> = { pass: 0, warn: 0, fail: 0, info: 0, skip: 0 };
  for (const c of checks) counts[c.status] += 1;
  const total = counts.pass + counts.warn + counts.fail;
  const value = total ? Math.round(((counts.pass + counts.warn * 0.5) / total) * 100) : 0;
  // A single failure caps the grade at C: something is broken for visitors.
  let grade: Score['grade'] = value >= 90 ? 'A' : value >= 75 ? 'B' : value >= 60 ? 'C' : value >= 40 ? 'D' : 'F';
  if (counts.fail && (grade === 'A' || grade === 'B')) grade = 'C';
  return { value, grade, counts };
}
