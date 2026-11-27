import { DomainError } from '../../../shared/domain/domain-error';

export class StandardsModelError extends DomainError {
  constructor(message: string) {
    super(message, 'STANDARDS_MODEL_VIOLATION');
  }
}

export interface StandardsVersion {
  readonly version: string;
  readonly releaseDate: string;
  readonly breakingChanges: readonly string[];
  readonly migrationGuide: string;
  readonly status: 'draft' | 'published';
}

export interface StandardsGrace {
  readonly id: string;
  readonly standardsVersion: string;
  readonly startedAt: string;
  readonly expiresAt: string;
  readonly coveredInstallationIds: readonly string[];
}

export interface ComplianceReport {
  readonly id: string;
  readonly moduleInstallationId: string;
  readonly standardsVersion: string;
  readonly assessedAt: string;
  readonly violations: readonly string[];
  readonly status: 'compliant' | 'non_compliant';
}

export interface ComplianceTransition {
  readonly moduleInstallationId: string;
  readonly standardsVersion: string;
  readonly priorStatus: 'compliant' | 'non_compliant';
  readonly newStatus: 'compliant' | 'non_compliant';
  readonly timestamp: string;
}

export function createStandardsVersion(input: StandardsVersion): StandardsVersion {
  if (
    !/^\d+\.\d+\.\d+$/.test(input.version) ||
    !Number.isFinite(Date.parse(input.releaseDate)) ||
    !input.migrationGuide.trim()
  ) {
    throw new StandardsModelError('Standards version is invalid.');
  }
  return Object.freeze({
    ...input,
    breakingChanges: Object.freeze([...input.breakingChanges]),
  });
}
