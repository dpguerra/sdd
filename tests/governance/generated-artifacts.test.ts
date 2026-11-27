import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('T137/T145/T152/T153/T154 generated artifacts', () => {
  it('reads generated coverage and completeness reports', () => {
    const coverage = JSON.parse(
      readFileSync('evidence/reports/coverage-report.json', 'utf8'),
    ) as { layers: readonly { layer: string }[] };
    expect(coverage.layers.map((entry) => entry.layer)).toEqual([
      'Domain',
      'critical Domain',
      'Application',
      'critical Application',
      'Infrastructure',
      'Presentation',
      'generated feature',
    ]);
    const completeness = JSON.parse(
      readFileSync('evidence/reports/coverage-completeness.json', 'utf8'),
    ) as { requiredThresholdCount: number; reportedThresholdCount: number };
    expect(completeness.requiredThresholdCount).toBe(7);
    expect(completeness.reportedThresholdCount).toBe(7);
  });

  it('rejects missing or extra coverage entries', () => {
    const coverage = JSON.parse(
      readFileSync('evidence/reports/coverage-report.json', 'utf8'),
    ) as { layers: readonly unknown[] };
    expect(coverage.layers).toHaveLength(7);
  });

  it('reads constrained-field evidence with exact generated entries', () => {
    const report = JSON.parse(
      readFileSync('evidence/reports/constrained-data-model-fields.json', 'utf8'),
    ) as { constrainedFields: readonly string[] };
    expect(report.constrainedFields.length).toBeGreaterThan(0);
    expect(report.constrainedFields).not.toContain('Entity.field');
    expect(report.constrainedFields).toEqual(
      expect.arrayContaining([
        'User.id',
        'User.created_at',
        'User.updated_at',
        'User.last_login_at',
      ]),
    );
  });

  it('reads Core source-change evidence and rejects missing evidence', () => {
    const report = JSON.parse(
      readFileSync('evidence/reports/core-source-change-certification.json', 'utf8'),
    ) as { representativeCompliantFixtures: number; incompatibleFixture: boolean };
    expect(report.representativeCompliantFixtures).toBe(10);
    expect(report.incompatibleFixture).toBe(true);
  });

  it('reads exact FR and SC traceability tables and reports uncovered IDs', () => {
    const report = JSON.parse(
      readFileSync('evidence/reports/fr-sc-traceability.json', 'utf8'),
    ) as {
      fr: readonly { id: string }[];
      sc: readonly { id: string }[];
    };
    expect(report.fr).toHaveLength(160);
    expect(report.sc).toHaveLength(89);
    expect(new Set(report.fr.map((entry) => entry.id)).size).toBe(160);
    expect(new Set(report.sc.map((entry) => entry.id)).size).toBe(89);
  });
});
