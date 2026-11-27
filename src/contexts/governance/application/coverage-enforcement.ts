import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

export interface LayerCoverage {
  readonly layer: string;
  readonly covered: number;
  readonly denominator: number;
}

export interface CoverageThresholdResult {
  readonly layer: string;
  readonly threshold: number;
  readonly measured: number;
  readonly passed: boolean;
  readonly denominator: number;
}

export function evaluateCoverageThreshold(
  coverage: LayerCoverage,
  threshold: number,
): CoverageThresholdResult {
  if (coverage.denominator <= 0 || coverage.covered < 0 || coverage.covered > coverage.denominator) {
    throw new ValidationError('Coverage denominator or numerator is invalid.');
  }
  if (threshold <= 0 || threshold > 100) {
    throw new ValidationError('Coverage threshold is invalid.');
  }
  const measured =
    coverage.denominator === 0
      ? 0
      : (coverage.covered / coverage.denominator) * 100;
  return Object.freeze({
    layer: coverage.layer,
    threshold,
    measured,
    passed: measured >= threshold,
    denominator: coverage.denominator,
  });
}
