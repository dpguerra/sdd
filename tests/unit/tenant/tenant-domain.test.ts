import { describe, expect, it } from 'vitest';
import { changeTenantStatus, createTenant, TenantValidationError } from '../../../src/contexts/tenant/domain/tenant';

const input = { id: 'tenant-a', name: 'Tenant A', slug: 'tenant-a', parentTenantId: null, isolationRoot: 'root-a', createdAt: '2026-11-30T00:00:00Z' };

describe('tenant domain', () => {
  it('rejects timestamps without an explicit UTC offset', () => {
    expect(() => createTenant({ ...input, createdAt: '2026-11-30T00:00:00' }))
      .toThrow('A valid timestamp with a UTC offset is required.');
  });

  it('rejects unsupported status changes and accepts known states', () => {
    const tenant = createTenant(input);
    expect(() => changeTenantStatus(tenant, 'deleted' as 'active', input.createdAt))
      .toThrow('Invalid tenant status.');
    expect(changeTenantStatus(tenant, 'suspended', '2026-11-30T01:00:00Z').status).toBe('suspended');
    expect(new TenantValidationError('bad').code).toBe('TENANT_VALIDATION_FAILED');
  });
});
