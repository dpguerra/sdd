import { randomUUID } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import {
  TenantLifecyclePort,
  ProvisioningResult,
  TenantProvisioningCommand,
} from '../application/tenant-lifecycle';
import {
  TenantProvisioningEffects,
  TenantProvisioningUnitOfWork,
} from '../application/ports/tenant-provisioning-unit-of-work';
import { createTenant, Tenant } from '../domain/tenant';
import { normalizeTenantSlug } from '../../../shared/application/validation/comparison-keys';
import { PlatformPersistenceScope } from '../application/ports/tenant-repository';

export class PostgresTenantLifecycle
  implements TenantProvisioningUnitOfWork, TenantLifecyclePort
{
  constructor(
    private readonly prisma: PrismaClient,
    private readonly effects: (tx: Prisma.TransactionClient) => TenantProvisioningEffects,
  ) {}

  async provision(
    command: TenantProvisioningCommand,
  ): Promise<ProvisioningResult> {
    const idempotencyScope = 'platform';
    try {
      return await this.prisma.$transaction(async (tx) => {
        const existing = await tx.$queryRaw<
          Array<{ request_fingerprint: string; response_payload: unknown }>
        >(Prisma.sql`
          SELECT request_fingerprint, response_payload
          FROM tenant.idempotency_records
          WHERE principal_id = ${command.actorId}
            AND scope_id = ${idempotencyScope}
            AND operation = 'createTenant'
            AND idempotency_key = ${command.idempotencyKey}
          LIMIT 1
        `);
        const fingerprint = JSON.stringify({
          name: command.name,
          slug: normalizeTenantSlug(command.slug),
          parentTenantId: command.parentTenantId,
        });
        if (existing[0] !== undefined) {
          if (existing[0].request_fingerprint !== fingerprint) {
            return { outcome: 'idempotency_conflict' };
          }
          const payload = existing[0].response_payload as
            { tenantId: string } | undefined;
          if (payload?.tenantId !== undefined) {
            const tenant = await this.loadById(tx, payload.tenantId);
            if (tenant !== null) return { outcome: 'created', tenant };
          }
        }
        if (
          command.parentTenantId !== null &&
          (
            await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
              SELECT id FROM tenant.tenants
              WHERE id = ${command.parentTenantId}
              LIMIT 1
            `)
          )[0] === undefined
        ) {
          return { outcome: 'parent_not_found' };
        }
        const tenantId = randomUUID();
        const isolationRoot = `tenant:${tenantId}`;
        const now = new Date().toISOString();
        const tenant = createTenant({
          id: tenantId,
          name: command.name,
          slug: command.slug,
          parentTenantId: command.parentTenantId,
          isolationRoot,
          createdAt: now,
        });
        await tx.$executeRaw(Prisma.sql`
          INSERT INTO tenant.tenants (
            id, name, slug, slug_comparison_key, status, parent_tenant_id,
            isolation_root, created_at, updated_at, version
          ) VALUES (
            ${tenant.id}, ${tenant.name}, ${tenant.slug},
            ${normalizeTenantSlug(tenant.slug)}, ${tenant.status},
            ${tenant.parentTenantId}, ${tenant.isolationRoot},
            ${now}::timestamptz, ${now}::timestamptz, 1
          )
        `);
        await tx.$executeRaw(Prisma.sql`
          INSERT INTO tenant.idempotency_records (
            principal_id, scope_id, operation, idempotency_key,
            request_fingerprint, response_payload, in_progress,
            created_at, completed_at
          ) VALUES (
            ${command.actorId}, 'platform', 'createTenant',
            ${command.idempotencyKey}, ${fingerprint},
            ${JSON.stringify({ tenantId: tenant.id })}::jsonb,
            false, ${now}::timestamptz, ${now}::timestamptz
          )
        `);
        await this.effects(tx).recordCreation(command, tenant);
        return { outcome: 'created', tenant };
      });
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

  async find(
    scope: PlatformPersistenceScope,
    tenantId: string,
  ): Promise<{ readonly tenant: Tenant; readonly version: string } | null> {
    const tenant = await this.loadById(this.prisma, tenantId);
    return tenant === null
      ? null
      : { tenant, version: `"${await this.getVersion(scope, tenantId)}"` };
  }

  async save(command: {
    readonly scope: PlatformPersistenceScope;
    readonly tenant: Tenant;
    readonly expectedVersion: string;
    readonly actorId: string;
    readonly correlationId: string;
  }): Promise<{ readonly outcome: 'updated' | 'version_conflict' }> {
    const expected = Number(command.expectedVersion.replaceAll('"', ''));
    const count = await this.prisma.$executeRaw(Prisma.sql`
      UPDATE tenant.tenants
      SET status = ${command.tenant.status},
          updated_at = ${command.tenant.updatedAt}::timestamptz,
          version = version + 1
      WHERE id = ${command.tenant.id}
        AND version = ${expected}
    `);
    return count === 1
      ? { outcome: 'updated' }
      : { outcome: 'version_conflict' };
  }

  private async getVersion(
    _scope: PlatformPersistenceScope,
    tenantId: string,
  ): Promise<number> {
    const rows = await this.prisma.$queryRaw<
      Array<{ version: number }>
    >(Prisma.sql`
      SELECT version FROM tenant.tenants WHERE id = ${tenantId} LIMIT 1
    `);
    return rows[0]?.version ?? 0;
  }

  private async loadById(
    client: PrismaClient | Prisma.TransactionClient,
    tenantId: string,
  ): Promise<Tenant | null> {
    const rows = await client.$queryRaw<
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
      SELECT id, name, slug, status, parent_tenant_id, isolation_root,
             created_at, updated_at
      FROM tenant.tenants
      WHERE id = ${tenantId}
      LIMIT 1
    `);
    const row = rows[0];
    if (row === undefined) return null;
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
