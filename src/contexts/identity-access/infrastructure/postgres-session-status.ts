import { Prisma, PrismaClient } from '@prisma/client';
import {
  SessionStatus,
  SessionStatusPort,
  SessionRevocationPort,
} from '../application/ports/session-status';
import { AuthenticationAuditEffects, TenantSessionRevocationPort } from '../application/session-lifecycle';
import { InfrastructureError } from '../../../shared/application/errors/error-hierarchy';

export class PostgresSessionStatus
  implements SessionStatusPort, SessionRevocationPort, TenantSessionRevocationPort
{
  constructor(
    private readonly prisma: PrismaClient,
    private readonly auditForTransaction?: (tx: Prisma.TransactionClient) => AuthenticationAuditEffects,
  ) {}

  async getStatus(sessionId: string): Promise<SessionStatus> {
    const rows = await this.prisma.$queryRaw<
      Array<{ principal_id: string; status: 'active' | 'revoked' | 'expired' }>
    >(Prisma.sql`
      SELECT principal_id, status
      FROM identity.session_status
      WHERE session_id = ${sessionId}
      LIMIT 1
    `);
    const row = rows[0];
    if (row === undefined) return { status: 'revoked' };
    if (row.status === 'active') {
      return { status: 'active', principalId: row.principal_id };
    }
    return { status: row.status };
  }

  async revokeSession(sessionId: string): Promise<void> {
    await this.prisma.$executeRaw(Prisma.sql`
      UPDATE identity.session_status SET status = 'revoked'
      WHERE session_id = ${sessionId}
    `);
  }

  async revokeCurrent(input: Parameters<TenantSessionRevocationPort['revokeCurrent']>[0]): Promise<boolean> {
    if (this.auditForTransaction === undefined) {
      throw new InfrastructureError('Authentication audit is required for logout.');
    }
    const auditForTransaction = this.auditForTransaction;
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.$executeRaw(Prisma.sql`
        UPDATE identity.session_status s SET status = 'revoked'
        FROM identity.users u, tenant.tenants t
        WHERE s.session_id = ${input.sessionId} AND s.principal_id = ${input.principalId}
          AND s.status = 'active' AND u.id = s.principal_id AND u.tenant_id = ${input.tenantId}
          AND u.status = 'active' AND t.id = u.tenant_id AND t.status = 'active'
      `);
      if (updated !== 1) return false;
      await auditForTransaction(tx).recordAuthentication({
        action: 'logout', outcome: 'accepted', tenantId: input.tenantId,
        principalId: input.principalId, sessionId: input.sessionId,
        correlationId: input.correlationId, occurredAt: new Date().toISOString(),
      });
      return true;
    });
  }

  async revokeAllForPrincipal(principalId: string): Promise<void> {
    await this.prisma.$executeRaw(Prisma.sql`
      UPDATE identity.session_status SET status = 'revoked'
      WHERE principal_id = ${principalId}
    `);
  }
}
