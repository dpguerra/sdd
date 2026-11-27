import { Prisma, PrismaClient } from '@prisma/client';
import {
  ConfigurationCandidate,
  TenantConfigurationRepository,
} from '../application/tenant-settings';
import { TenantPersistenceScope } from '../../../shared/application/persistence/persistence-ports';
import { AuthorizationError } from '../../../shared/application/errors/error-hierarchy';

export class PostgresTenantConfigurationRepository implements TenantConfigurationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(
    scope: TenantPersistenceScope,
  ): Promise<readonly ConfigurationCandidate[]> {
    const rows = await this.prisma.$queryRaw<
      Array<{
        key: string;
        source: 'environment' | 'file' | 'database';
        scope_type: 'global' | 'tenant' | 'module';
        tenant_id: string | null;
        module_id: string | null;
        value: unknown | null;
        secret_reference: string | null;
      }>
    >(Prisma.sql`
      SELECT key, source, scope_type, tenant_id, module_id, value, secret_reference
      FROM configuration.configuration_values
      WHERE scope_type = 'global'
         OR (scope_type = 'tenant' AND tenant_id = ${scope.tenantId})
         OR (scope_type = 'module' AND tenant_id = ${scope.tenantId})
    `);
    return rows.map((row) => ({
      key: row.key,
      source: row.source,
      scope:
        row.scope_type === 'global'
          ? { kind: 'global' as const }
          : row.scope_type === 'tenant'
            ? { kind: 'tenant' as const, tenantId: row.tenant_id ?? '' }
            : {
                kind: 'module' as const,
                tenantId: row.tenant_id ?? '',
                moduleId: row.module_id ?? '',
              },
      content:
        row.secret_reference === null
          ? { kind: 'value' as const, value: row.value }
          : {
              kind: 'secret' as const,
              secretReference: row.secret_reference,
            },
    }));
  }

  async upsert(
    scope: TenantPersistenceScope,
    candidate: ConfigurationCandidate,
  ): Promise<ConfigurationCandidate> {
    if (candidate.scope.kind === 'global') {
      throw new AuthorizationError(
        'Tenant repository cannot write global configuration.',
      );
    }
    if (
      candidate.scope.kind === 'tenant' &&
      candidate.scope.tenantId !== scope.tenantId
    ) {
      throw new AuthorizationError('Cross-tenant configuration write denied.');
    }
    if (
      candidate.scope.kind === 'module' &&
      candidate.scope.tenantId !== scope.tenantId
    ) {
      throw new AuthorizationError(
        'Cross-tenant module configuration write denied.',
      );
    }
    const tenantId =
      candidate.scope.kind === 'tenant' || candidate.scope.kind === 'module'
        ? candidate.scope.tenantId
        : null;
    const moduleId =
      candidate.scope.kind === 'module' ? candidate.scope.moduleId : null;
    const value =
      candidate.content.kind === 'value' ? candidate.content.value : null;
    const secretReference =
      candidate.content.kind === 'secret'
        ? candidate.content.secretReference
        : null;
    await this.prisma.$executeRaw(Prisma.sql`
      INSERT INTO configuration.configuration_values (
        id, key, scope_type, tenant_id, module_id, source, value,
        secret_reference, valid_from, updated_at
      ) VALUES (
        ${`${scope.tenantId}:${candidate.key}:${candidate.scope.kind}`},
        ${candidate.key}, ${candidate.scope.kind}, ${tenantId}, ${moduleId},
        ${candidate.source}, ${value === null ? null : JSON.stringify(value)}::jsonb,
        ${secretReference}, now(), now()
      )
      ON CONFLICT (key, scope_type, tenant_id, module_id, source)
      DO UPDATE SET value = EXCLUDED.value,
                    secret_reference = EXCLUDED.secret_reference,
                    updated_at = now()
    `);
    return candidate;
  }
}
