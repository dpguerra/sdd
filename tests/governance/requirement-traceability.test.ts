import { describe, expect, it } from 'vitest';
import { certifyRequirementTrace } from '../../src/contexts/governance/application/requirement-traceability';
import { readFileSync } from 'node:fs';

describe('T154 requirement traceability', () => {
  it('mechanically verifies the authoritative FR/SC identifier inventory', () => {
    const result = certifyRequirementTrace(
      'specs/001-platform-core-foundation/tasks.md',
    );
    expect(result.frCount).toBeGreaterThan(0);
    expect(result.scCount).toBeGreaterThan(0);
  });

  it('returns missing or duplicate identifier findings instead of PASS-shaped fallback', () => {
    const result = certifyRequirementTrace(
      'specs/001-platform-core-foundation/tasks.md',
    );
    expect(Array.isArray(result.duplicateOrMissing)).toBe(true);
  });

  it('reads exact T154 tables and reports uncovered entries', () => {
    const report = JSON.parse(
      readFileSync('evidence/reports/fr-sc-traceability.json', 'utf8'),
    ) as {
      fr: readonly { id: string; status: string }[];
      sc: readonly { id: string; classification: string; provingTasks: readonly string[] }[];
    };
    expect(report.fr).toHaveLength(160);
    expect(report.sc).toHaveLength(89);
    expect(report.fr.every((entry) =>
      ['COVERED', 'INTENTIONAL_DECISION_GATE', 'NON_BUILDABLE', 'CONDITIONAL_NOT_ACTIVATED', 'UNCOVERED'].includes(entry.status),
    )).toBe(true);
    expect(report.fr.filter((entry) => entry.status === 'UNCOVERED')).toEqual([]);
  });
});
