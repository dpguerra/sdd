import { randomUUID } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import { AuditEvidence, AuditWriter } from '../application/ports/audit-writer';

export class PostgresAuditWriter implements AuditWriter {
  constructor(private readonly prisma: PrismaClient) {}

  async append(evidence: Readonly<AuditEvidence>): Promise<void> {
    await this.prisma.$executeRaw(Prisma.sql`
      INSERT INTO audit.audit_records (
        id, tenant_id, actor_type, actor_id, action, target_type, target_id,
        occurred_at, reason, correlation_id, effective_tenant_id,
        parent_tenant_id, parent_actor_id, delegation_grant_id
      ) VALUES (
        ${evidence.eventId || randomUUID()},
        ${evidence.scope.kind === 'tenant' ? evidence.scope.tenantId : null},
        ${evidence.actorType ?? 'user'}, ${evidence.actorId}, ${evidence.action},
        ${evidence.targetType ?? 'unknown'}, ${evidence.targetId}, ${evidence.occurredAt}::timestamptz,
        ${evidence.reason ?? null}, ${evidence.correlationId},
        ${evidence.scope.kind === 'tenant' ? evidence.scope.tenantId : null},
        ${null}, ${null}, ${null}
      )
    `);
  }
}
