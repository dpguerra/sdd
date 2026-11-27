import { RequestScope, tenantScope } from '../security/request-context';

export type TenantPersistenceScope = Extract<RequestScope, { kind: 'tenant' }>;

export interface TenantPredicate {
  readonly tenantId: string;
}

export interface TenantTransaction {
  readonly scope: TenantPersistenceScope;
}

export interface TenantTransactionPort {
  inTenantTransaction<T>(
    scope: TenantPersistenceScope,
    work: (transaction: TenantTransaction) => Promise<T>,
  ): Promise<T>;
}

export interface TenantRepository<T> {
  findById(transaction: TenantTransaction, id: string): Promise<T | null>;
}

export interface RowLevelSecurityContextPort {
  applyTenantContext(transaction: TenantTransaction): Promise<void>;
}

export function tenantPredicate(
  scope: TenantPersistenceScope,
): TenantPredicate {
  return { tenantId: tenantScope(scope.tenantId).tenantId };
}
