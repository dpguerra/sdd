import { Prisma, PrismaClient } from '@prisma/client';
import {
  IdentityCreateResult,
  IdentityRepository,
  UserCreationOptions,
} from '../application/ports/identity-repository';
import { RoleAssignment, TenantUser } from '../domain/user-role';

export class PostgresIdentityRepository implements IdentityRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createTenantUser(
    tenantId: string,
    user: TenantUser,
    options?: UserCreationOptions,
  ): Promise<IdentityCreateResult> {
    return this.prisma.$transaction(async (tx) => {
        const tenant = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
          SELECT id FROM tenant.tenants WHERE id = ${tenantId} AND status = 'active' FOR UPDATE
        `);
        if (tenant[0] === undefined) return { outcome: 'tenant_not_found' } as const;
        if (options !== undefined) {
          const records = await tx.$queryRaw<Array<{
            fingerprint: string;
            user_id: string;
            email: string;
            email_comparison_key: string;
            password_hash: string;
            display_name: string;
            created_at: Date;
          }>>(Prisma.sql`
            SELECT r.fingerprint, r.user_id, r.email, r.email_comparison_key,
                   u.password_hash, r.display_name, r.created_at
            FROM identity.user_creation_records r
            JOIN identity.users u ON u.id = r.user_id AND u.tenant_id = r.tenant_id
            WHERE r.tenant_id = ${tenantId}
              AND r.principal_id = ${options.idempotency.principalId}
              AND r.idempotency_key = ${options.idempotency.key}
          `);
          const record = records[0];
          if (record !== undefined) {
            if (record.fingerprint !== options.idempotency.fingerprint) {
              return { outcome: 'idempotency_conflict' } as const;
            }
            const createdAt = record.created_at.toISOString();
            return { outcome: 'created', user: Object.freeze({
              id: record.user_id, tenantId, email: record.email,
              emailComparisonKey: record.email_comparison_key,
              passwordHash: record.password_hash, displayName: record.display_name,
              status: 'active' as const, createdAt, updatedAt: createdAt,
              lastLoginAt: null, deactivatedAt: null,
            }) } as const;
          }
        }
        const inserted = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
          INSERT INTO identity.users (
            id, tenant_id, email, email_comparison_key, password_hash,
            display_name, status, created_at, updated_at, last_login_at, deactivated_at
          ) VALUES (
            ${user.id}, ${tenantId}, ${user.email}, ${user.emailComparisonKey},
            ${user.passwordHash}, ${user.displayName}, ${user.status},
            ${user.createdAt}::timestamptz, ${user.updatedAt}::timestamptz,
            NULL, ${user.deactivatedAt}::timestamptz
          )
          ON CONFLICT (tenant_id, email_comparison_key) DO NOTHING
          RETURNING id
        `);
        if (inserted.length === 0) return { outcome: 'email_conflict' } as const;
        if (options !== undefined) {
          for (const assignment of options.assignments) {
            await tx.$executeRaw(Prisma.sql`
              INSERT INTO identity.user_roles (user_id, role_id, tenant_id, assigned_at, assigned_by)
              VALUES (${assignment.userId}, ${assignment.roleId}, ${tenantId},
                      ${assignment.assignedAt}::timestamptz, ${assignment.assignedBy})
            `);
          }
          await tx.$executeRaw(Prisma.sql`
            INSERT INTO identity.user_creation_records (
              tenant_id, principal_id, idempotency_key, fingerprint, user_id,
              email, email_comparison_key, display_name, created_at
            ) VALUES (
              ${tenantId}, ${options.idempotency.principalId}, ${options.idempotency.key},
              ${options.idempotency.fingerprint}, ${user.id}, ${user.email},
              ${user.emailComparisonKey}, ${user.displayName}, ${user.createdAt}::timestamptz
            )
          `);
        }
        return { outcome: 'created', user } as const;
      });
  }

  async findTenantUser(
    tenantId: string,
    emailComparisonKey: string,
  ): Promise<TenantUser | null> {
    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        tenant_id: string;
        email: string;
        email_comparison_key: string;
        password_hash: string;
        display_name: string;
        status: 'active' | 'deactivated';
        created_at: Date;
        updated_at: Date;
        last_login_at: Date | null;
        deactivated_at: Date | null;
      }>
    >(Prisma.sql`
      SELECT id, tenant_id, email, email_comparison_key, password_hash,
             display_name, status, created_at, updated_at, last_login_at, deactivated_at
      FROM identity.users
      WHERE tenant_id = ${tenantId}
        AND email_comparison_key = ${emailComparisonKey}
      LIMIT 1
    `);
    return rows[0] === undefined ? null : this.mapUser(rows[0]);
  }

  async findUserById(
    tenantId: string,
    userId: string,
  ): Promise<TenantUser | null> {
    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        tenant_id: string;
        email: string;
        email_comparison_key: string;
        password_hash: string;
        display_name: string;
        status: 'active' | 'deactivated';
        created_at: Date;
        updated_at: Date;
        last_login_at: Date | null;
        deactivated_at: Date | null;
      }>
    >(Prisma.sql`
      SELECT id, tenant_id, email, email_comparison_key, password_hash,
             display_name, status, created_at, updated_at, last_login_at, deactivated_at
      FROM identity.users
      WHERE tenant_id = ${tenantId} AND id = ${userId}
      LIMIT 1
    `);
    return rows[0] === undefined ? null : this.mapUser(rows[0]);
  }

  async replaceRoles(
    tenantId: string,
    userId: string,
    assignments: readonly RoleAssignment[],
  ): Promise<'updated' | 'conflict'> {
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw(Prisma.sql`
          DELETE FROM identity.user_roles
          WHERE tenant_id = ${tenantId} AND user_id = ${userId}
        `);
        for (const assignment of assignments) {
          await tx.$executeRaw(Prisma.sql`
            INSERT INTO identity.user_roles (
              user_id, role_id, tenant_id, assigned_at, assigned_by
            ) VALUES (
              ${assignment.userId}, ${assignment.roleId}, ${assignment.tenantId},
              ${assignment.assignedAt}::timestamptz, ${assignment.assignedBy}
            )
          `);
        }
      });
      return 'updated';
    } catch {
      return 'conflict';
    }
  }

  async saveUser(
    tenantId: string,
    user: TenantUser,
  ): Promise<'updated' | 'conflict'> {
    const count = await this.prisma.$executeRaw(Prisma.sql`
      UPDATE identity.users
      SET status = ${user.status},
          updated_at = ${user.updatedAt}::timestamptz,
          deactivated_at = ${user.deactivatedAt}::timestamptz
      WHERE tenant_id = ${tenantId} AND id = ${user.id}
    `);
    return count === 1 ? 'updated' : 'conflict';
  }

  async assignRole(
    tenantId: string,
    assignment: RoleAssignment,
  ): Promise<'updated' | 'conflict'> {
    if (
      assignment.tenantId !== tenantId ||
      assignment.roleId.trim().length === 0
    ) {
      return 'conflict';
    }
    try {
      await this.prisma.$executeRaw(Prisma.sql`
        INSERT INTO identity.user_roles (
          user_id, role_id, tenant_id, assigned_at, assigned_by
        ) VALUES (
          ${assignment.userId}, ${assignment.roleId}, ${assignment.tenantId},
          ${assignment.assignedAt}::timestamptz, ${assignment.assignedBy}
        )
        ON CONFLICT (user_id, role_id, tenant_id) DO NOTHING
      `);
      return 'updated';
    } catch {
      return 'conflict';
    }
  }

  private mapUser(row: {
    id: string;
    tenant_id: string;
    email: string;
    email_comparison_key: string;
    password_hash: string;
    display_name: string;
    status: 'active' | 'deactivated';
    created_at: Date;
    updated_at: Date;
    last_login_at: Date | null;
    deactivated_at: Date | null;
  }): TenantUser {
    return Object.freeze({
      id: row.id,
      tenantId: row.tenant_id,
      email: row.email,
      emailComparisonKey: row.email_comparison_key,
      passwordHash: row.password_hash,
      displayName: row.display_name,
      status: row.status,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
      lastLoginAt: row.last_login_at?.toISOString() ?? null,
      deactivatedAt: row.deactivated_at?.toISOString() ?? null,
    });
  }
}
