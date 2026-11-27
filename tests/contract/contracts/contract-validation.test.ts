import { describe, expect, it } from 'vitest';
import { validateFoundationContracts } from '../../../src/contexts/governance/application/contract-validation';

describe('T139 contract validation', () => {
  it('computes contract validation and rejects forbidden Notification and Child routes', () => {
    const result = validateFoundationContracts(
      'specs/001-platform-core-foundation/contracts/openapi.yaml',
      'specs/001-platform-core-foundation/contracts/integration-events-v1.yaml',
      [
        'specs/001-platform-core-foundation/contracts/notification-application.schema.json',
        'specs/001-platform-core-foundation/contracts/child-provisioning-request.schema.json',
        'specs/001-platform-core-foundation/contracts/module-api-declarations.schema.json',
      ],
    );
    expect(result.passed).toBe(true);
    expect(result.childProvisioningRoutes).toEqual([]);
  });

  it('reports missing contracts instead of fabricating PASS', () => {
    const result = validateFoundationContracts(
      'specs/001-platform-core-foundation/contracts/openapi.yaml',
      'specs/001-platform-core-foundation/contracts/integration-events-v1.yaml',
      ['specs/001-platform-core-foundation/contracts/missing.json'],
    );
    expect(result.passed).toBe(false);
  });
});
