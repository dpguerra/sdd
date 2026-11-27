import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

export interface DeploymentCapacityProfile {
  readonly id: string;
  readonly deploymentId: string;
  readonly serviceObjectiveRef: string;
  readonly validationConditions: readonly string[];
  readonly testEvidenceRefs: readonly string[];
  readonly gateStatus: Readonly<
    Record<
      'G-DEPLOY-001' | 'G-PERSIST-006' | 'G-RESILIENCE-001',
      'pending' | 'approved'
    >
  >;
}

export interface DeploymentReadinessResult {
  readonly ready: boolean;
  readonly missingEvidence: readonly string[];
  readonly universalTargetIntroduced: false;
  readonly blockedCapacityClaims: boolean;
}

export function validateDeploymentReadiness(
  profile: DeploymentCapacityProfile,
): DeploymentReadinessResult {
  if (
    !profile.id.trim() ||
    !profile.deploymentId.trim() ||
    !profile.serviceObjectiveRef.trim()
  ) {
    throw new ValidationError('Deployment capacity profile is incomplete.');
  }
  const missing: string[] = [];
  if (profile.validationConditions.length === 0) {
    missing.push('G-DEPLOY-001:validationConditions');
  }
  if (profile.testEvidenceRefs.length === 0) {
    missing.push('G-DEPLOY-001:testEvidence');
  }
  if (profile.gateStatus['G-DEPLOY-001'] !== 'approved') {
    missing.push('G-DEPLOY-001');
  }
  if (profile.gateStatus['G-PERSIST-006'] !== 'approved') {
    missing.push('G-PERSIST-006');
  }
  if (profile.gateStatus['G-RESILIENCE-001'] !== 'approved') {
    missing.push('G-RESILIENCE-001');
  }
  return Object.freeze({
    ready: missing.length === 0,
    missingEvidence: Object.freeze(missing),
    universalTargetIntroduced: false,
    blockedCapacityClaims: missing.length > 0,
  });
}
