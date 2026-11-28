import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('defect register inventory', () => {
  it('contains exactly one row for every FR and SC', () => {
    const text = readFileSync('evidence/reports/defect-register.md', 'utf8');
    const rows = [...text.matchAll(/^\|\s*((?:FR|SC)-\d+)\s*\|/gm)]
      .map((match) => match[1]);
    const expected = [
      ...Array.from({ length: 160 }, (_, index) =>
        `FR-${String(index + 1).padStart(3, '0')}`,
      ),
      ...Array.from({ length: 89 }, (_, index) =>
        `SC-${String(index + 1).padStart(3, '0')}`,
      ),
    ];
    const counts = new Map<string, number>();
    for (const id of rows) {
      if (id !== undefined) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const missing = expected.filter((id) => !counts.has(id));
    const duplicates = [...counts].filter(([, count]) => count !== 1);
    const extra = [...counts.keys()].filter((id) => !expected.includes(id));
    expect({ count: rows.length, missing, duplicates, extra }).toEqual({
      count: 249,
      missing: [],
      duplicates: [],
      extra: [],
    });
  });
});
