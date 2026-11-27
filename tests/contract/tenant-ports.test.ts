import { expect, it } from 'vitest';
import { tenantPredicate } from '../../src/shared/application/persistence/persistence-ports';
import { tenantScope } from '../../src/shared/application/security/request-context';
import { ValidationError } from '../../src/shared/application/errors/error-hierarchy';

it('derives persistence predicates from the authoritative tenant scope', () => {
  expect(tenantPredicate(tenantScope('tenant-a'))).toEqual({
    tenantId: 'tenant-a',
  });
  expect(tenantPredicate(tenantScope('tenant-b'))).not.toEqual({
    tenantId: 'tenant-a',
  });
  expect(() => tenantPredicate({ kind: 'tenant', tenantId: ' ' })).toThrow(
    ValidationError,
  );
});
