import { ArchitectureFinding } from './architecture-certification';

export interface ArchitectureCertificationReport {
  readonly passed: boolean;
  readonly findingCount: number;
  readonly findings: readonly ArchitectureFinding[];
  readonly ciBlocked: boolean;
}

export function createArchitectureCertificationReport(
  findings: readonly ArchitectureFinding[],
): ArchitectureCertificationReport {
  const frozenFindings = Object.freeze([...findings]);
  const passed = frozenFindings.length === 0;
  return Object.freeze({
    passed,
    findingCount: frozenFindings.length,
    findings: frozenFindings,
    ciBlocked: !passed,
  });
}
