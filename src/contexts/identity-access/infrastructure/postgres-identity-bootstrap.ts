import { Prisma, PrismaClient } from '@prisma/client';
import {
  BootstrapCommitResult,
  InitialAdminBootstrapPort,
  InitialAdminCommit,
} from '../application/bootstrap-tenant-admin';
import { normalizeEmail } from '../application/normalization';

export class PostgresIdentityBootstrap implements InitialAdminBootstrapPort {
  constructor(private readonly prisma: PrismaClient) {}

  async tryBootstrap(
    commit: InitialAdminCommit,
  ): Promise<BootstrapCommitResult> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const tenant = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
          SELECT id FROM tenant.tenants WHERE id = ${commit.user.tenantId} LIMIT 1
        `);
        if (tenant[0] === undefined) {
          throw new TenantNotFoundError();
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
        await tx.$executeRaw(Prisma.sql`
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
        `);
        await tx.$executeRaw(Prisma.sql`
          INSERT INTO identity.user_roles (
            user_id, role_id, tenant_id, assigned_at, assigned_by
          ) VALUES (
            ${commit.assignment.userId}, ${commit.assignment.roleId},
            ${commit.assignment.tenantId}, ${commit.assignment.assignedAt}::timestamptz,
            ${commit.assignment.assignedBy}
          )
        `);
      });
      return { outcome: 'created' };
    } catch (error: unknown) {
      if (error instanceof TenantNotFoundError)
        return { outcome: 'tenant_not_found' };
      if (error instanceof AdministratorExistsError)
        return { outcome: 'administrator_exists' };
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return { outcome: 'already_bootstrapped' };
      }
      throw error;
    }
  }
}

class TenantNotFoundError extends Error {}
class AdministratorExistsError extends Error {}
