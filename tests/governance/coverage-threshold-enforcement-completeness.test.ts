import { describe, expect, it } from 'vitest';
import { evaluateCoverageThreshold } from '../../src/contexts/governance/application/coverage-enforcement';

describe('T145 coverage threshold completeness', () => {
  it('requires every constitutional threshold independently', () => {
    const thresholds = [
      ['Domain', 85],
      ['critical Domain', 95],
      ['Application', 85],
      ['critical Application', 95],
      ['Infrastructure', 70],
      ['Presentation', 60],
      ['generated feature', 85],
    ] as const;
    const results = thresholds.map(([layer, threshold]) =>
      evaluateCoverageThreshold({ layer, covered: 100, denominator: 100 }, threshold),
    );
    expect(results.every((result) => result.passed)).toBe(true);
  });

  it('does not compensate a failed independent threshold', () => {
    const result = evaluateCoverageThreshold(
      { layer: 'Infrastructure', covered: 69, denominator: 100 },
      70,
    );
    expect(result.passed).toBe(false);
  });
});
