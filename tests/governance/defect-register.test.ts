import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const classifications = [
  'DEFECT_BEHAVIOR',
  'DEFECT_NOT_WIRED',
  'PROOF_ONLY',
  'PROVEN',
  'GATED',
  'OPEN_TASK',
  'CONDITIONAL',
  'NON_BUILDABLE',
  'DOCUMENTARY',
] as const;
const classificationPattern = new RegExp(
  `\\|\\s*(${classifications.join('|')})\\b`,
);
const validGates = new Set([
  'G-PERSIST-003',
  'G-PERSIST-005',
  'G-PERSIST-006',
  'G-DEPLOY-001',
  'G-RESILIENCE-001',
  'G-OBS-001',
  'G-GATEWAY-001',
]);

function registerRows(text: string): string[] {
  return text.split(/\r?\n/).filter((line) =>
    /^\|\s*(?:FR|SC)-\d{3}\s*\|/.test(line),
  );
}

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

    it('matches every classified row to the consolidated summary and denominator', () => {
      const text = readFileSync('evidence/reports/defect-register.md', 'utf8');
      const rows = registerRows(text);
      const counts = new Map<string, number>(
        classifications.map((classification) => [classification, 0]),
      );
      for (const row of rows) {
        const classification = classificationPattern.exec(row)?.[1];
        expect(classification, row).toBeDefined();
        if (classification !== undefined) {
          counts.set(classification, (counts.get(classification) ?? 0) + 1);
        }
      }

      const summary = new Map<string, number>();
      for (const match of text.matchAll(
        /^\|\s*(DEFECT_BEHAVIOR|DEFECT_NOT_WIRED|PROOF_ONLY|PROVEN|GATED|OPEN_TASK|CONDITIONAL|NON_BUILDABLE|DOCUMENTARY)\s*\|\s*(\d+)\s*\|/gm,
      )) {
        const classification = match[1];
        const count = match[2];
        expect(classification).toBeDefined();
        expect(count).toBeDefined();
        if (classification !== undefined && count !== undefined) {
          expect(summary.has(classification), classification).toBe(false);
          summary.set(classification, Number(count));
        }
      }
      expect(summary.size).toBe(classifications.length);
      for (const classification of classifications) {
        expect(summary.get(classification), classification).toBe(
          counts.get(classification),
        );
      }
      expect([...counts.values()].reduce((total, count) => total + count, 0)).toBe(
        249,
      );
      expect([...summary.values()].reduce((total, count) => total + count, 0)).toBe(
        249,
      );
    });

    it('requires allowed open-task owners and valid deferred gates', () => {
      const text = readFileSync('evidence/reports/defect-register.md', 'utf8');
      const gateStatus: unknown = JSON.parse(
        readFileSync('evidence/reports/decision-gate-status.json', 'utf8'),
      );
      expect(gateStatus).toHaveProperty('gates');
      if (
        typeof gateStatus !== 'object' ||
        gateStatus === null ||
        !('gates' in gateStatus) ||
        typeof gateStatus.gates !== 'object' ||
        gateStatus.gates === null
      ) {
        throw new TypeError('Decision gate status must contain a gates object.');
      }
      for (const row of registerRows(text)) {
        const classification = classificationPattern.exec(row)?.[1];
        if (classification === 'OPEN_TASK') {
          expect(row).toMatch(/\bT(?:137|140|141)\b/);
        }
        if (classification === 'GATED') {
          const gates = [...row.matchAll(/\bG-[A-Z]+-\d{3}\b/g)].map(
            (match) => match[0],
          );
          expect(gates.length, row).toBeGreaterThan(0);
          for (const gate of gates) {
            expect(validGates.has(gate), gate).toBe(true);
            expect(Reflect.get(gateStatus.gates, gate), gate).toBe('DEFERRED');
          }
        }
      }
  });
});
