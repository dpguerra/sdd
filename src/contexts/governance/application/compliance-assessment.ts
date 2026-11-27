import { ValidationError } from '../../../shared/application/errors/error-hierarchy';
import {
  ComplianceReport,
  ComplianceTransition,
} from '../domain/standards-models';

export interface ModuleComplianceInput {
  readonly moduleInstallationId: string;
  readonly standardsVersion: string;
  readonly isCore: boolean;
  readonly dependencies: readonly string[];
  readonly violations: readonly string[];
  readonly assessedAt: string;
}

export interface ComplianceHistoryStore {
  save(report: ComplianceReport): Promise<void>;
  saveTransition(transition: ComplianceTransition): Promise<void>;
}

export function assessCompliance(
  input: ModuleComplianceInput,
): ComplianceReport {
  if (
    !input.moduleInstallationId.trim() ||
    !input.standardsVersion.trim() ||
    !Number.isFinite(Date.parse(input.assessedAt))
  ) {
    throw new ValidationError('Compliance assessment input is incomplete.');
  }
  const violations = input.isCore ? Object.freeze([]) : Object.freeze([...input.violations]);
  return Object.freeze({
    id: `compliance:${input.moduleInstallationId}:${input.standardsVersion}:${input.assessedAt}`,
    moduleInstallationId: input.moduleInstallationId,
    standardsVersion: input.standardsVersion,
    assessedAt: input.assessedAt,
    violations,
    status: violations.length === 0 ? 'compliant' : 'non_compliant',
  });
}

export async function recordComplianceReport(
  store: ComplianceHistoryStore,
  report: ComplianceReport,
): Promise<void> {
  if (
    !report.id.trim() ||
    !report.moduleInstallationId.trim() ||
    !report.standardsVersion.trim() ||
    !Number.isFinite(Date.parse(report.assessedAt))
  ) {
    throw new ValidationError('Compliance report is incomplete.');
  }
  await store.save(Object.freeze({
    ...report,
    violations: Object.freeze([...report.violations]),
  }));
}

export async function recordComplianceTransition(
  store: ComplianceHistoryStore,
  transition: ComplianceTransition,
): Promise<void> {
  if (
    !transition.moduleInstallationId.trim() ||
    !transition.standardsVersion.trim() ||
    !Number.isFinite(Date.parse(transition.timestamp))
  ) {
    throw new ValidationError('Compliance transition is incomplete.');
  }
  await store.saveTransition(Object.freeze({ ...transition }));
}
