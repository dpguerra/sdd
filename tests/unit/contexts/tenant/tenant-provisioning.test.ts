import { describe, expect, it } from 'vitest';
import {
  changeTenantStatus,
  createTenant,
  TenantValidationError,
} from '../../../../src/contexts/tenant/domain/tenant';

const root = {
  id: 'tenant-a',
  name: 'Example',
  slug: 'example',
  parentTenantId: null,
  isolationRoot: 'boundary-a',
  createdAt: '2026-11-27T00:00:00.000Z',
};

describe('tenant model', () => {
  it('creates an active root or child without inferring access from the parent', () => {
    const tenant = createTenant(root);
    expect(tenant).toMatchObject({
      status: 'active',
      parentTenantId: null,
      createdAt: root.createdAt,
      updatedAt: root.createdAt,
    });
    expect(
      createTenant({ ...root, id: 'child', parentTenantId: root.id }),
    ).toMatchObject({ parentTenantId: root.id, status: 'active' });
  });

  it('rejects invalid tenant names, slugs and boundary references', () => {
    for (const invalid of [
      { ...root, name: '' },
      { ...root, name: 'x'.repeat(201) },
      { ...root, slug: '-invalid' },
      { ...root, slug: 'x'.repeat(64) },
      { ...root, isolationRoot: '' },
    ]) {
      expect(() => createTenant(invalid)).toThrow(TenantValidationError);
    }
  });

  it('soft-suspends and reactivates without mutating tenant identity or the prior record', () => {
    const tenant = createTenant(root);
    const suspended = changeTenantStatus(
      tenant,
      'suspended',
      '2026-11-27T01:00:00.000Z',
    );
    expect(suspended).toMatchObject({ id: tenant.id, status: 'suspended' });
    expect(tenant.status).toBe('active');
    expect(
      changeTenantStatus(suspended, 'active', '2026-11-27T02:00:00.000Z')
        .status,
    ).toBe('active');
  });
});
