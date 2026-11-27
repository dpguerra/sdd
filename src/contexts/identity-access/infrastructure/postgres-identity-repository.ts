import { Prisma, PrismaClient } from '@prisma/client';
import {
  IdentityCreateResult,
  IdentityRepository,
} from '../application/ports/identity-repository';
import { RoleAssignment, TenantUser } from '../domain/user-role';

export class PostgresIdentityRepository implements IdentityRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createTenantUser(
    tenantId: string,
    user: TenantUser,
  ): Promise<IdentityCreateResult> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const tenant = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
          SELECT id FROM tenant.tenants WHERE id = ${tenantId} LIMIT 1
        `);
        if (tenant[0] === undefined) throw new TenantNotFoundError();
        await tx.$executeRaw(Prisma.sql`
          INSERT INTO identity.users (
            id, tenant_id, email, email_comparison_key, password_hash,
            display_name, status, created_at, updated_at, last_login_at, deactivated_at
          ) VALUES (
            ${user.id}, ${tenantId}, ${user.email}, ${user.emailComparisonKey},
            ${user.passwordHash}, ${user.displayName}, ${user.status},
            ${user.createdAt}::timestamptz, ${user.updatedAt}::timestamptz,
            NULL, ${user.deactivatedAt}::timestamptz
          )
        `);
      });
      return { outcome: 'created', user };
    } catch (error: unknown) {
      if (error instanceof TenantNotFoundError) {
        return { outcome: 'tenant_not_found' };
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return { outcome: 'email_conflict' };
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2010'
      ) {
        const meta = error.meta;
        if (
          typeof meta === 'object' &&
          meta !== null &&
          'code' in meta &&
          meta.code === '23505'
        ) {
          return { outcome: 'email_conflict' };
        }
      }
      throw error;
    }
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

class TenantNotFoundError extends Error {}
