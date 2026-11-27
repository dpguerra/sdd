import { readFileSync } from 'node:fs';

export interface RequirementTraceResult {
  readonly frCount: number;
  readonly scCount: number;
  readonly duplicateOrMissing: readonly string[];
  readonly passed: boolean;
}

export function certifyRequirementTrace(taskPath: string): RequirementTraceResult {
  const text = readFileSync(taskPath, 'utf8');
  const fr = [...text.matchAll(/FR-(\d{3})/g)].map((match) => match[1]);
  const sc = [...text.matchAll(/SC-(\d{3})/g)].map((match) => match[1]);
  const duplicateOrMissing: string[] = [];
  for (const [kind, values, from, to] of [
    ['FR', fr, 1, 160],
    ['SC', sc, 1, 89],
  ] as const) {
    for (let index = from; index <= to; index += 1) {
      const id = String(index).padStart(3, '0');
      const count = values.filter((value) => value === id).length;
      if (count === 0) duplicateOrMissing.push(`${kind}-${id}:missing`);
      if (count > 1) duplicateOrMissing.push(`${kind}-${id}:duplicate`);
    }
  }
  return Object.freeze({
    frCount: new Set(fr).size,
    scCount: new Set(sc).size,
    duplicateOrMissing: Object.freeze(duplicateOrMissing),
    passed: duplicateOrMissing.length === 0,
  });
}
