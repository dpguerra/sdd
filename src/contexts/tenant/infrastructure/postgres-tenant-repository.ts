import { PrismaClient, Prisma } from '@prisma/client';
import {
  TenantRepository,
  TenantCreationResult,
  PlatformPersistenceScope,
} from '../application/ports/tenant-repository';
import { Tenant } from '../domain/tenant';
import { TenantPersistenceScope } from '../../../shared/application/persistence/persistence-ports';
import { normalizeTenantSlug } from '../../../shared/application/validation/comparison-keys';

export class PostgresTenantRepository implements TenantRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findInTenantScope(
    scope: TenantPersistenceScope,
  ): Promise<Tenant | null> {
    const row = await this.prisma.$queryRaw<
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
      WHERE id = ${scope.tenantId}
      LIMIT 1
    `);
    if (row[0] === undefined) return null;
    return this.toTenant(row[0]);
  }

  async createWithUniqueSlug(
    scope: PlatformPersistenceScope,
    tenant: Tenant,
  ): Promise<TenantCreationResult> {
    if (scope.kind !== 'platform') {
      return { outcome: 'slug_conflict' };
    }
    try {
      await this.prisma.$executeRaw(Prisma.sql`
        INSERT INTO tenant.tenants (
          id, name, slug, slug_comparison_key, status, parent_tenant_id,
          isolation_root, created_at, updated_at, version
        ) VALUES (
          ${tenant.id}, ${tenant.name}, ${tenant.slug},
          ${normalizeTenantSlug(tenant.slug)}, ${tenant.status},
          ${tenant.parentTenantId}, ${tenant.isolationRoot},
          ${tenant.createdAt}::timestamptz, ${tenant.updatedAt}::timestamptz,
          1
        )
      `);
      return { outcome: 'created', tenant };
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return { outcome: 'slug_conflict' };
      }
      throw error;
    }
  }

  private toTenant(row: {
    id: string;
    name: string;
    slug: string;
    status: 'active' | 'suspended';
    parent_tenant_id: string | null;
    isolation_root: string;
    created_at: Date;
    updated_at: Date;
  }): Tenant {
    return Object.freeze({
      id: row.id,
      name: row.name,
      slug: row.slug,
      status: row.status,
      parentTenantId: row.parent_tenant_id,
      isolationRoot: row.isolation_root,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    });
  }
}
