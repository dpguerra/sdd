import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  mapTenantAdministrationOperation,
  TENANT_ADMINISTRATION_OPERATIONS,
} from '../../../src/channels/rest/tenant-administration.adapter';

describe('tenant administration REST capability mapping', () => {
  it('maps only contracted tenant, bootstrap, identity, and configuration operations', () => {
    expect(mapTenantAdministrationOperation('createTenant')).toBe(
      'createTenant',
    );
    expect(() =>
      mapTenantAdministrationOperation('childProvisioning'),
    ).toThrow();
  });

  it('keeps ChildProvisioningRequest out of OpenAPI and the adapter', () => {
    const openapi = readFileSync(
      'specs/001-platform-core-foundation/contracts/openapi.yaml',
      'utf8',
    );
    expect(openapi).not.toContain('operationId: childProvisioning');
    expect(openapi).not.toContain('/child-provisioning');
    expect(TENANT_ADMINISTRATION_OPERATIONS).not.toContain('childProvisioning');
  });
});
