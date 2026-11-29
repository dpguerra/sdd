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

export interface RoleReplacementOptions {
  readonly expectedVersion: number;
  readonly actorId: string;
  readonly sessionId: string;
  readonly correlationId: string;
  readonly occurredAt: string;
}

export interface RoleReplacementAuditEvent {
  readonly tenantId: string | null;
  readonly actorId: string | null;
  readonly targetId: string;
  readonly correlationId: string;
  readonly occurredAt: string;
  readonly outcome: 'accepted' | 'denied';
  readonly reason: string | null;
}

export interface RoleReplacementAuditEffects {
  recordRoleReplacement(event: RoleReplacementAuditEvent): Promise<void>;
}

export type RoleReplacementResult =
  | 'updated'
  | 'conflict'
  | 'not_found'
  | 'precondition_failed'
  | 'authorization_denied';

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
    options: RoleReplacementOptions,
  ): Promise<RoleReplacementResult>;
  saveUser(tenantId: string, user: TenantUser): Promise<'updated' | 'conflict'>;
  assignRole(
    tenantId: string,
    assignment: RoleAssignment,
  ): Promise<'updated' | 'conflict'>;
}
