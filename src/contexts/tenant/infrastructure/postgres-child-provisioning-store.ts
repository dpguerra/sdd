import { Prisma, PrismaClient } from '@prisma/client';
import {
  ChildProvisioningRequestRecord,
  ChildProvisioningStore,
} from '../application/request-child-provisioning';

export class PostgresChildProvisioningStore implements ChildProvisioningStore {
  constructor(private readonly prisma: PrismaClient) {}

  async submit(record: ChildProvisioningRequestRecord): Promise<
    | {
        readonly outcome: 'accepted';
        readonly record: ChildProvisioningRequestRecord;
      }
    | {
        readonly outcome: 'replay';
        readonly record: ChildProvisioningRequestRecord;
      }
    | { readonly outcome: 'conflict'; readonly fingerprint: string }
  > {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const existing = await tx.$queryRaw<
          Array<{ idempotency_fingerprint: string; request_id: string }>
        >(Prisma.sql`
          SELECT idempotency_fingerprint, request_id
          FROM tenant.child_provisioning_requests
          WHERE requester_user_id = ${record.requesterUserId}
            AND parent_tenant_id = ${record.parentTenantId}
            AND idempotency_key = ${record.idempotencyKey}
          LIMIT 1
        `);
        if (existing[0] !== undefined) {
          if (
            existing[0].idempotency_fingerprint !== record.idempotencyIdentity
          ) {
            return {
              outcome: 'conflict' as const,
              fingerprint: existing[0].idempotency_fingerprint,
            };
          }
          const replay = await this.loadById(tx, existing[0].request_id);
          if (replay === null) {
            throw new Error('Idempotency record was missing.');
          }
          return { outcome: 'replay' as const, record: replay };
        }
        await tx.$executeRaw(Prisma.sql`
          INSERT INTO tenant.child_provisioning_requests (
            request_id, parent_tenant_id, requester_user_id, proposed_name,
            proposed_slug, idempotency_key, idempotency_fingerprint, status,
            creation_authorized, submitted_at, correlation_id, trace_id, version,
            classification, audit_reference
          ) VALUES (
            ${record.requestId}, ${record.parentTenantId}, ${record.requesterUserId},
            ${record.proposedName}, ${record.proposedSlug}, ${record.idempotencyKey},
            ${record.idempotencyIdentity}, 'received', false,
            ${record.submittedAt}::timestamptz, ${record.correlationId},
            ${record.traceId}, 1, ${record.classification}, ${record.auditReference}
          )
        `);
        await tx.$executeRaw(Prisma.sql`
          INSERT INTO tenant.idempotency_records (
            principal_id, scope_id, operation, idempotency_key,
            request_fingerprint, response_payload, in_progress,
            created_at, completed_at
          ) VALUES (
            ${record.requesterUserId}, ${record.parentTenantId},
            'request_child_provisioning', ${record.idempotencyKey},
            ${record.idempotencyIdentity},
            ${JSON.stringify(record)}::jsonb,
            false, ${record.submittedAt}::timestamptz,
            ${record.submittedAt}::timestamptz
          )
        `);
        return { outcome: 'accepted' as const, record };
      });
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const replay = await this.loadByIdempotency(record);
        if (replay !== null) {
          if (replay.idempotencyIdentity === record.idempotencyIdentity) {
            return { outcome: 'replay' as const, record: replay };
          }
          return {
            outcome: 'conflict' as const,
            fingerprint: replay.idempotencyIdentity,
          };
        }
      }
      throw error;
    }
  }

  async load(
    requestId: string,
  ): Promise<ChildProvisioningRequestRecord | null> {
    return this.loadById(this.prisma, requestId);
  }

  async close(
    requestId: string,
    expectedVersion: number,
    closed: ChildProvisioningRequestRecord,
  ): Promise<
    | {
        readonly outcome: 'closed';
        readonly record: ChildProvisioningRequestRecord;
      }
    | { readonly outcome: 'lost' }
    | { readonly outcome: 'wrong_state' }
  > {
    const count = await this.prisma.$executeRaw(Prisma.sql`
      UPDATE tenant.child_provisioning_requests
      SET status = 'closed',
          closure_outcome = ${closed.closureOutcome ?? null},
          closed_at = ${closed.closedAt ?? null}::timestamptz,
          closed_by = ${closed.closedBy ?? null},
          created_tenant_id = ${closed.createdTenantId ?? null},
          creation_operation = ${closed.creationOperation ?? null},
          creation_authority = ${closed.creationAuthority ?? null},
          creation_evidence_reference = ${closed.creationEvidenceReference ?? null},
          governing_authority_reference = ${closed.governingAuthorityReference ?? null},
          correlation_id = ${closed.correlationId},
          trace_id = ${closed.traceId},
          version = ${closed.version},
          audit_reference = ${closed.auditReference}
      WHERE request_id = ${requestId}
        AND status = 'received'
        AND version = ${expectedVersion}
    `);
    if (count === 1) return { outcome: 'closed', record: closed };
    const current = await this.load(requestId);
    if (current === null) return { outcome: 'wrong_state' };
    if (current.status !== 'received') return { outcome: 'wrong_state' };
    return { outcome: 'lost' };
  }

  private async loadByIdempotency(
    record: ChildProvisioningRequestRecord,
  ): Promise<ChildProvisioningRequestRecord | null> {
    const row = await this.prisma.$queryRaw<
      Array<{ request_id: string }>
    >(Prisma.sql`
      SELECT request_id
      FROM tenant.child_provisioning_requests
      WHERE requester_user_id = ${record.requesterUserId}
        AND parent_tenant_id = ${record.parentTenantId}
        AND idempotency_key = ${record.idempotencyKey}
      LIMIT 1
    `);
    return row[0] === undefined
      ? null
      : this.loadById(this.prisma, row[0].request_id);
  }

  private async loadById(
    client: PrismaClient | Prisma.TransactionClient,
    requestId: string,
  ): Promise<ChildProvisioningRequestRecord | null> {
    const rows = await client.$queryRaw<
      Array<{
        request_id: string;
        parent_tenant_id: string;
        requester_user_id: string;
        proposed_name: string;
        proposed_slug: string;
        idempotency_key: string;
        idempotency_fingerprint: string;
        status: 'received' | 'closed';
        closure_outcome: 'not_approved' | 'withdrawn' | 'fulfilled' | null;
        submitted_at: Date;
        closed_at: Date | null;
        closed_by: string | null;
        created_tenant_id: string | null;
        creation_operation: 'createTenant' | null;
        creation_authority: 'platform_operator' | null;
        creation_evidence_reference: string | null;
        governing_authority_reference: string | null;
        correlation_id: string;
        trace_id: string;
        version: number;
        classification: string;
        audit_reference: string;
      }>
    >(Prisma.sql`
      SELECT * FROM tenant.child_provisioning_requests
      WHERE request_id = ${requestId}
      LIMIT 1
    `);
    const row = rows[0];
    if (row === undefined) return null;
    return {
      requestId: row.request_id,
      parentTenantId: row.parent_tenant_id,
      requesterUserId: row.requester_user_id,
      proposedName: row.proposed_name,
      proposedSlug: row.proposed_slug,
      idempotencyKey: row.idempotency_key,
      idempotencyIdentity: row.idempotency_fingerprint,
      status: row.status,
      creationAuthorized: false,
      ...(row.closure_outcome === null
        ? {}
        : { closureOutcome: row.closure_outcome }),
      submittedAt: row.submitted_at.toISOString(),
      ...(row.closed_at === null
        ? {}
        : { closedAt: row.closed_at.toISOString() }),
      ...(row.closed_by === null ? {} : { closedBy: row.closed_by }),
      ...(row.created_tenant_id === null
        ? {}
        : { createdTenantId: row.created_tenant_id }),
      ...(row.creation_operation === null
        ? {}
        : { creationOperation: row.creation_operation }),
      ...(row.creation_authority === null
        ? {}
        : { creationAuthority: row.creation_authority }),
      ...(row.creation_evidence_reference === null
        ? {}
        : { creationEvidenceReference: row.creation_evidence_reference }),
      ...(row.governing_authority_reference === null
        ? {}
        : { governingAuthorityReference: row.governing_authority_reference }),
      correlationId: row.correlation_id,
      traceId: row.trace_id,
      version: row.version,
      classification: row.classification,
      auditReference: row.audit_reference,
    };
  }
}
