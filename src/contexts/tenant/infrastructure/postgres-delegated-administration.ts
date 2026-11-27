import { Prisma, PrismaClient } from '@prisma/client';
import {
  DelegationReader,
  DelegationSnapshot,
} from '../application/delegated-administration';
import { createTenant } from '../domain/tenant';

export class PostgresDelegationReader implements DelegationReader {
  constructor(private readonly prisma: PrismaClient) {}

  async loadForValidation(
    childTenantId: string,
    grantId: string,
  ): Promise<DelegationSnapshot | null> {
    const rows = await this.prisma.$queryRaw<
      Array<{
        grant_id: string;
        child_tenant_id: string;
        parent_tenant_id: string;
        allowed_operations: string[];
        status: 'active' | 'revoked';
        created_by: string;
        created_at: Date;
        revoked_by: string | null;
        revoked_at: Date | null;
        revocation_reason: string | null;
      }>
    >(Prisma.sql`
      SELECT id AS grant_id, child_tenant_id, parent_tenant_id, allowed_operations,
             status, created_by, created_at, revoked_by, revoked_at, revocation_reason
      FROM tenant.delegated_administration_grants
      WHERE id = ${grantId} AND child_tenant_id = ${childTenantId}
      LIMIT 1
    `);
    const row = rows[0];
    if (row === undefined) return null;
    const tenants = await this.prisma.$queryRaw<
      Array<{
        id: string;
        name: string;
        slug: string;
        status: 'active' | 'suspended';
        parent_tenant_id: string | null;
        isolation_root: string;
        created_at: Date;
        updated_at: Date;
      }>
    >(Prisma.sql`
      SELECT id, name, slug, status, parent_tenant_id, isolation_root, created_at, updated_at
      FROM tenant.tenants
      WHERE id IN (${childTenantId}, ${row.parent_tenant_id})
    `);
    const childRow = tenants.find((tenant) => tenant.id === childTenantId);
    const parentRow = tenants.find(
      (tenant) => tenant.id === row.parent_tenant_id,
    );
    if (childRow === undefined || parentRow === undefined) return null;
    const tenantFrom = (tenant: typeof childRow) =>
      createTenant({
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        parentTenantId: tenant.parent_tenant_id,
        isolationRoot: tenant.isolation_root,
        createdAt: tenant.created_at.toISOString(),
      });
    return {
      grant: {
        id: row.grant_id,
        childTenantId: row.child_tenant_id,
        parentTenantId: row.parent_tenant_id,
        allowedOperations: row.allowed_operations,
        status: row.status,
        createdBy: row.created_by,
        createdAt: row.created_at.toISOString(),
        revokedBy: row.revoked_by,
        revokedAt: row.revoked_at?.toISOString() ?? null,
        revocationReason: row.revocation_reason,
      },
      parent: tenantFrom(parentRow),
      child: tenantFrom(childRow),
    };
  }
}
