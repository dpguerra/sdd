import { describe, expect, it } from 'vitest';
import { validateDeploymentReadiness } from '../../../src/contexts/governance/application/deployment-readiness';

describe('deployment-specific readiness', () => {
  it('computes readiness and blocks capacity claims until every gate is approved', () => {
    const result = validateDeploymentReadiness({
      id: 'profile-a',
      deploymentId: 'deployment-a',
      serviceObjectiveRef: 'objective-a',
      validationConditions: ['tested workload profile'],
      testEvidenceRefs: ['evidence-a'],
      gateStatus: {
        'G-DEPLOY-001': 'pending',
        'G-PERSIST-006': 'approved',
        'G-RESILIENCE-001': 'approved',
      },
    });
    expect(result.ready).toBe(false);
    expect(result.blockedCapacityClaims).toBe(true);
    expect(result.universalTargetIntroduced).toBe(false);
  });

  it('rejects incomplete profiles and universal recovery targets', () => {
    expect(() =>
      validateDeploymentReadiness({
        id: '',
        deploymentId: '',
        serviceObjectiveRef: '',
        validationConditions: [],
        testEvidenceRefs: [],
        gateStatus: {
          'G-DEPLOY-001': 'approved',
          'G-PERSIST-006': 'approved',
          'G-RESILIENCE-001': 'approved',
        },
      }),
    ).toThrow();
  });
});
