import { describe, expect, it } from 'vitest';
import {
  assessCompliance,
  recordComplianceTransition,
} from '../../../src/contexts/governance/application/compliance-assessment';

describe('compliance reports and provenance', () => {
  it('lists violations and remediation guidance through report data', () => {
    const report = assessCompliance({
      moduleInstallationId: 'module-a',
      standardsVersion: '2.0.0',
      isCore: false,
      dependencies: [],
      violations: ['migration guide missing', 'prohibited infrastructure import'],
      assessedAt: '2026-11-27T00:00:00Z',
    });
    expect(report.status).toBe('non_compliant');
    expect(report.violations).toContain('migration guide missing');
  });

  it('returns a compliant core report when no violations are applicable', () => {
    const report = assessCompliance({
      moduleInstallationId: 'core',
      standardsVersion: '2.0.0',
      isCore: true,
      dependencies: [],
      violations: ['artificial violation excluded from core'],
      assessedAt: '2026-11-27T00:00:00Z',
    });
    expect(report.status).toBe('compliant');
    expect(report.violations).toEqual([]);
  });

  it('retains immutable transition history with canonical concepts', async () => {
    const saved: unknown[] = [];
    await recordComplianceTransition(
      {
        save: async () => undefined,
        saveTransition: async (transition) => {
          saved.push(transition);
        },
      },
      {
        moduleInstallationId: 'module-a',
        standardsVersion: '2.0.0',
        priorStatus: 'compliant',
        newStatus: 'non_compliant',
        timestamp: '2026-11-27T00:01:00Z',
      },
    );
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      moduleInstallationId: 'module-a',
      standardsVersion: '2.0.0',
      priorStatus: 'compliant',
      newStatus: 'non_compliant',
    });
  });
});
