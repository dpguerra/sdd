import { describe, expect, it } from 'vitest';
import { evaluateCoverageThreshold } from '../../src/contexts/governance/application/coverage-enforcement';

describe('T137 coverage threshold enforcement', () => {
  it('computes independent pass/fail thresholds', () => {
    expect(evaluateCoverageThreshold({ layer: 'Domain', covered: 86, denominator: 100 }, 85).passed).toBe(true);
    expect(evaluateCoverageThreshold({ layer: 'Application', covered: 84, denominator: 100 }, 85).passed).toBe(false);
  });

  it('rejects invalid denominator evidence', () => {
    expect(() => evaluateCoverageThreshold({ layer: 'Domain', covered: 1, denominator: 0 }, 85)).toThrow();
  });
});
