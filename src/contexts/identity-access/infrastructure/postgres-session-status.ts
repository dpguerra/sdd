import { Prisma, PrismaClient } from '@prisma/client';
import {
  SessionStatus,
  SessionStatusPort,
  SessionRevocationPort,
} from '../application/ports/session-status';

export class PostgresSessionStatus
  implements SessionStatusPort, SessionRevocationPort
{
  constructor(private readonly prisma: PrismaClient) {}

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

  async revokeAllForPrincipal(principalId: string): Promise<void> {
    await this.prisma.$executeRaw(Prisma.sql`
      UPDATE identity.session_status SET status = 'revoked'
      WHERE principal_id = ${principalId}
    `);
  }
}
