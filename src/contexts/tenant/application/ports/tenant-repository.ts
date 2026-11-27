import { Tenant } from '../../domain/tenant';
import { TenantPersistenceScope } from '../../../../shared/application/persistence/persistence-ports';
import { RequestScope } from '../../../../shared/application/security/request-context';

export type PlatformPersistenceScope = Extract<
  RequestScope,
  { kind: 'platform' }
>;

export type TenantCreationResult =
  | { readonly outcome: 'created'; readonly tenant: Tenant }
  | { readonly outcome: 'slug_conflict' };

export interface TenantRepository {
  /** Tenant.parent_tenant_id is organizational; Tenant.isolation_root is opaque. */
  findInTenantScope(scope: TenantPersistenceScope): Promise<Tenant | null>;
  /** Atomically enforce Tenant.slug uniqueness ignoring case across the deployment. */
  createWithUniqueSlug(
    scope: PlatformPersistenceScope,
    tenant: Tenant,
  ): Promise<TenantCreationResult>;
}
