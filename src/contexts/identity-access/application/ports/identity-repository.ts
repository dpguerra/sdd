import { RoleAssignment, TenantUser } from '../../domain/user-role';

export type IdentityCreateResult =
  | { readonly outcome: 'created'; readonly user: TenantUser }
  | { readonly outcome: 'email_conflict' | 'tenant_not_found' | 'idempotency_conflict' };

export interface UserCreationOptions {
  readonly assignments: readonly RoleAssignment[];
  readonly idempotency: {
    readonly principalId: string;
    readonly key: string;
    readonly fingerprint: string;
  };
}

export interface IdentityRepository {
  createTenantUser(
    tenantId: string,
    user: TenantUser,
    options?: UserCreationOptions,
  ): Promise<IdentityCreateResult>;
  findTenantUser(
    tenantId: string,
    emailComparisonKey: string,
  ): Promise<TenantUser | null>;
  findUserById(tenantId: string, userId: string): Promise<TenantUser | null>;
  replaceRoles(
    tenantId: string,
    userId: string,
    assignments: readonly RoleAssignment[],
  ): Promise<'updated' | 'conflict'>;
  saveUser(tenantId: string, user: TenantUser): Promise<'updated' | 'conflict'>;
  assignRole(
    tenantId: string,
    assignment: RoleAssignment,
  ): Promise<'updated' | 'conflict'>;
}
