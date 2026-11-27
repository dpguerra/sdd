import { Prisma, PrismaClient } from '@prisma/client';
import {
  DelegatedAdministrationGrant,
  DelegatedGrantStore,
} from '../application/delegated-administration';

export class PostgresDelegatedGrantStore implements DelegatedGrantStore {
  constructor(private readonly prisma: PrismaClient) {}

  async create(
    grant: DelegatedAdministrationGrant,
  ): Promise<DelegatedAdministrationGrant> {
    await this.prisma.$executeRaw(Prisma.sql`
      INSERT INTO tenant.delegated_administration_grants (
        id, child_tenant_id, parent_tenant_id, allowed_operations, status,
        created_by, created_at, revoked_by, revoked_at, revocation_reason
      ) VALUES (
        ${grant.id}, ${grant.childTenantId}, ${grant.parentTenantId},
        ${grant.allowedOperations}::text[], ${grant.status}, ${grant.createdBy},
        ${grant.createdAt}::timestamptz, NULL, NULL, NULL
      )
    `);
    return Object.freeze({ ...grant });
  }

  async revoke(
    childTenantId: string,
    grantId: string,
    revocation: {
      readonly revokedBy: string;
      readonly revokedAt: string;
      readonly revocationReason: string;
    },
  ): Promise<DelegatedAdministrationGrant | null> {
    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        child_tenant_id: string;
        parent_tenant_id: string;
        allowed_operations: string[];
        status: 'active' | 'revoked';
        created_by: string;
        created_at: Date;
      }>
    >(Prisma.sql`
      UPDATE tenant.delegated_administration_grants
      SET status = 'revoked',
          revoked_by = ${revocation.revokedBy},
          revoked_at = ${revocation.revokedAt}::timestamptz,
          revocation_reason = ${revocation.revocationReason}
      WHERE id = ${grantId}
        AND child_tenant_id = ${childTenantId}
        AND status = 'active'
      RETURNING id, child_tenant_id, parent_tenant_id, allowed_operations,
                status, created_by, created_at
    `);
    const row = rows[0];
    if (row === undefined) return null;
    return Object.freeze({
      id: row.id,
      childTenantId: row.child_tenant_id,
      parentTenantId: row.parent_tenant_id,
      allowedOperations: row.allowed_operations,
      status: row.status,
      createdBy: row.created_by,
      createdAt: row.created_at.toISOString(),
      revokedBy: revocation.revokedBy,
      revokedAt: revocation.revokedAt,
      revocationReason: revocation.revocationReason,
    });
  }
}
