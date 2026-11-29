import { Prisma, PrismaClient } from '@prisma/client';
import { AuthenticationSessionStore } from '../application/authenticate-user';
import { InfrastructureError } from '../../../shared/application/errors/error-hierarchy';

const allowedRoles = ['tenant_admin', 'user', 'billing_manager', 'developer', 'governance_officer'];

export class PostgresAuthenticationSession implements AuthenticationSessionStore {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: Parameters<AuthenticationSessionStore['create']>[0]): ReturnType<AuthenticationSessionStore['create']> {
    return this.prisma.$transaction(async (tx) => {
      const users = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
        SELECT u.id FROM tenant.tenants t
        JOIN identity.users u ON u.tenant_id = t.id
        WHERE t.id = ${input.tenantId} AND t.status = 'active'
          AND u.id = ${input.userId} AND u.status = 'active'
          AND u.password_hash = ${input.passwordHash}
        FOR UPDATE OF t, u
      `);
      if (users.length === 0) return { outcome: 'invalid_credentials' } as const;
      const records = await tx.$queryRaw<Array<{
        fingerprint: string; session_id: string; issued_at: bigint; roles: string[];
      }>>(Prisma.sql`
        SELECT fingerprint, session_id, issued_at, roles FROM identity.session_creation_records
        WHERE tenant_id = ${input.tenantId} AND principal_id = ${input.userId}
          AND idempotency_key = ${input.idempotencyKey}
      `);
      const record = records[0];
      if (record !== undefined) {
        if (record.fingerprint !== input.fingerprint) return { outcome: 'idempotency_conflict' } as const;
        return { outcome: 'created', sessionId: record.session_id, issuedAt: Number(record.issued_at), roles: record.roles } as const;
      }
      const roleRows = await tx.$queryRaw<Array<{ role_id: string }>>(Prisma.sql`
        SELECT role_id FROM identity.user_roles
        WHERE user_id = ${input.userId} AND tenant_id = ${input.tenantId}
        ORDER BY role_id
      `);
      const roles = roleRows.map((row) => row.role_id);
      if (roles.some((role) => !allowedRoles.includes(role))) {
        throw new InfrastructureError('Identity has an unsupported tenant role.');
      }
      await tx.$executeRaw(Prisma.sql`
        INSERT INTO identity.session_status (session_id, principal_id, status)
        VALUES (${input.sessionId}, ${input.userId}, 'active')
      `);
      await tx.$executeRaw(Prisma.sql`
        INSERT INTO identity.session_creation_records (
          tenant_id, principal_id, idempotency_key, fingerprint, session_id, issued_at, roles
        ) VALUES (
          ${input.tenantId}, ${input.userId}, ${input.idempotencyKey}, ${input.fingerprint},
          ${input.sessionId}, ${input.issuedAt}::bigint,
          ARRAY[${roles.length === 0 ? Prisma.empty : Prisma.join(roles)}]::text[]
        )
      `);
      return { outcome: 'created', sessionId: input.sessionId, issuedAt: input.issuedAt, roles } as const;
    });
  }
}
