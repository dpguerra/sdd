import { DomainError } from '../../../shared/domain/domain-error';

export class TenantValidationError extends DomainError {
  constructor(message: string) {
    super(message, 'TENANT_VALIDATION_FAILED');
  }
}

export type TenantStatus = 'active' | 'suspended';

export interface Tenant {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly status: TenantStatus;
  readonly parentTenantId: string | null;
  readonly isolationRoot: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface NewTenant {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly parentTenantId: string | null;
  readonly isolationRoot: string;
  readonly createdAt: string;
}

export function validateTenantNameAndSlug(name: string, slug: string): void {
  if (
    typeof name !== 'string' ||
    name.length < 1 ||
    name.length > 200 ||
    typeof slug !== 'string' ||
    slug.length > 63 ||
    !/^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/.test(slug)
  ) {
    throw new TenantValidationError('Invalid tenant name or slug.');
  }
}

function utcInstant(value: string): string {
  if (
    typeof value !== 'string' ||
    !/(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ||
    !Number.isFinite(Date.parse(value))
  ) {
    throw new TenantValidationError(
      'A valid timestamp with a UTC offset is required.',
    );
  }
  return new Date(value).toISOString();
}

export function createTenant(input: NewTenant): Tenant {
  validateTenantNameAndSlug(input.name, input.slug);
  if (
    typeof input.id !== 'string' ||
    !input.id.trim() ||
    typeof input.isolationRoot !== 'string' ||
    !input.isolationRoot.trim() ||
    (input.parentTenantId !== null &&
      (typeof input.parentTenantId !== 'string' ||
        !input.parentTenantId.trim()))
  ) {
    throw new TenantValidationError('Invalid tenant identity or metadata.');
  }
  const timestamp = utcInstant(input.createdAt);
  return Object.freeze({
    id: input.id,
    name: input.name,
    slug: input.slug,
    parentTenantId: input.parentTenantId,
    isolationRoot: input.isolationRoot,
    status: 'active',
    createdAt: timestamp,
    updatedAt: timestamp,
  });
}

export function changeTenantStatus(
  tenant: Tenant,
  status: TenantStatus,
  updatedAt: string,
): Tenant {
  if (status !== 'active' && status !== 'suspended') {
    throw new TenantValidationError('Invalid tenant status.');
  }
  return Object.freeze({ ...tenant, status, updatedAt: utcInstant(updatedAt) });
}
