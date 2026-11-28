import { Prisma, PrismaClient } from '@prisma/client';
import {
  BootstrapCommitResult,
  InitialAdminBootstrapEffects,
  InitialAdminBootstrapPort,
  InitialAdminCommit,
} from '../application/bootstrap-tenant-admin';
import { normalizeEmail } from '../application/normalization';

export class PostgresIdentityBootstrap implements InitialAdminBootstrapPort {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly effects: (tx: Prisma.TransactionClient) => InitialAdminBootstrapEffects,
  ) {}

  async tryBootstrap(
    commit: InitialAdminCommit,
  ): Promise<BootstrapCommitResult> {
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const tenant = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
          SELECT id FROM tenant.tenants WHERE id = ${commit.user.tenantId} FOR UPDATE
        `);
        if (tenant[0] === undefined) {
          throw new TenantNotFoundError();
        }
        const existing = await tx.$queryRaw<Array<{
          principal_id: string;
          idempotency_key: string | null;
          request_fingerprint: string | null;
          user_id: string;
          email: string;
          display_name: string;
          created_at: Date;
        }>>(Prisma.sql`
          SELECT principal_id, idempotency_key, request_fingerprint,
                 user_id, email, display_name, created_at
          FROM identity.bootstrap_records
          WHERE tenant_id = ${commit.user.tenantId}
        `);
        const previous = existing[0];
        if (previous !== undefined) {
          if (
            commit.idempotency !== undefined &&
            previous.principal_id === commit.assignment.assignedBy &&
            previous.idempotency_key === commit.idempotency.key
          ) {
            if (previous.request_fingerprint !== commit.idempotency.fingerprint) {
              return { outcome: 'idempotency_conflict' } as const;
            }
            return {
              outcome: 'replayed',
              user: {
                id: previous.user_id,
                tenantId: commit.user.tenantId,
                email: previous.email,
                displayName: previous.display_name,
                status: 'active',
                createdAt: previous.created_at.toISOString(),
                updatedAt: previous.created_at.toISOString(),
                lastLoginAt: null,
                deactivatedAt: null,
              },
            } as const;
          }
          return { outcome: 'already_bootstrapped' } as const;
        }
        const admins = await tx.$queryRaw<
          Array<{ user_id: string }>
        >(Prisma.sql`
          SELECT ur.user_id
          FROM identity.user_roles ur
          WHERE ur.tenant_id = ${commit.user.tenantId}
            AND ur.role_id = 'tenant_admin'
          LIMIT 1
        `);
        if (admins[0] !== undefined) {
          throw new AdministratorExistsError();
        }
        const inserted = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
          INSERT INTO identity.users (
            id, tenant_id, email, email_comparison_key, password_hash,
            display_name, status, created_at, updated_at, last_login_at, deactivated_at
          ) VALUES (
            ${commit.user.id}, ${commit.user.tenantId}, ${commit.user.email},
            ${normalizeEmail(commit.user.email)}, ${commit.user.passwordHash},
            ${commit.user.displayName}, ${commit.user.status},
            ${commit.user.createdAt}::timestamptz, ${commit.user.updatedAt}::timestamptz,
            NULL, NULL
          )
          ON CONFLICT (tenant_id, email_comparison_key) DO NOTHING
          RETURNING id
        `);
        if (inserted.length === 0) return { outcome: 'email_conflict' } as const;
        await tx.$executeRaw(Prisma.sql`
          INSERT INTO identity.user_roles (
            user_id, role_id, tenant_id, assigned_at, assigned_by
          ) VALUES (
            ${commit.assignment.userId}, ${commit.assignment.roleId},
            ${commit.assignment.tenantId}, ${commit.assignment.assignedAt}::timestamptz,
            ${commit.assignment.assignedBy}
          )
        `);
        await tx.$executeRaw(Prisma.sql`
          INSERT INTO identity.bootstrap_records (
            tenant_id, user_id, email, display_name, created_at,
            principal_id, idempotency_key, request_fingerprint
          ) VALUES (
            ${commit.user.tenantId}, ${commit.user.id}, ${commit.user.email},
            ${commit.user.displayName}, ${commit.user.createdAt}::timestamptz,
            ${commit.assignment.assignedBy},
            ${commit.idempotency?.key ?? null}, ${commit.idempotency?.fingerprint ?? null}
          )
        `);
        await this.effects(tx).recordBootstrap(commit);
        return { outcome: 'created' } as const;
      });
      return result;
    } catch (error: unknown) {
      if (error instanceof TenantNotFoundError)
        return { outcome: 'tenant_not_found' };
      if (error instanceof AdministratorExistsError)
        return { outcome: 'administrator_exists' };
      throw error;
    }
  }
}

class TenantNotFoundError extends Error {}
class AdministratorExistsError extends Error {}
