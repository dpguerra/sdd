import { describe, expect, it, vi } from 'vitest';
import {
  recordTenantAudit,
  TenantAuditEvidence,
} from '../../../../src/contexts/audit/application/tenant-audit';
import { AuditWriter } from '../../../../src/contexts/audit/application/ports/audit-writer';

const delegation = {
  effectiveTenantId: 'child',
  parentTenantId: 'parent',
  parentActorId: 'parent-admin',
  delegationGrantId: 'grant',
};
const event: TenantAuditEvidence = {
  eventId: 'audit-1',
  occurredAt: '2026-11-27T00:00:00Z',
  actorType: 'user',
  actorId: 'parent-admin',
  action: 'updateTenant',
  targetType: 'tenant',
  targetId: 'child',
  correlationId: 'correlation',
  traceId: 'trace',
  scope: { kind: 'tenant', tenantId: 'child' },
  outcome: 'accepted',
  reason: 'sensitive reason',
  delegation,
  childRequest: null,
};

describe('tenant audit evidence', () => {
  it('records immutable attribution with a sanitized reason', async () => {
    const records: TenantAuditEvidence[] = [];
    const writer: AuditWriter<TenantAuditEvidence> = {
      append: vi.fn(async (record) => {
        records.push(record);
      }),
    };
    const sanitizer = { sanitize: vi.fn().mockResolvedValue('[REDACTED]') };
    await recordTenantAudit(event, writer, sanitizer);
    const record = records[0];
    expect(record).toMatchObject({
      reason: '[REDACTED]',
      delegation: {
        effectiveTenantId: 'child',
        parentTenantId: 'parent',
        delegationGrantId: 'grant',
      },
    });
    expect(Object.isFrozen(record)).toBe(true);
    expect(Object.isFrozen(record?.delegation)).toBe(true);
    expect(JSON.stringify(record)).not.toContain('sensitive reason');
  });

  it('rejects mismatched delegated attribution without writing evidence', async () => {
    const writer = { append: vi.fn().mockResolvedValue(undefined) };
    const sanitizer = { sanitize: vi.fn().mockResolvedValue('[REDACTED]') };
    await expect(
      recordTenantAudit(
        {
          ...event,
          delegation: { ...delegation, effectiveTenantId: 'other' },
        },
        writer,
        sanitizer,
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(writer.append).not.toHaveBeenCalled();
  });

  it('retains child request closure and evidence attribution', async () => {
    const records: TenantAuditEvidence[] = [];
    const writer: AuditWriter<TenantAuditEvidence> = {
      append: vi.fn(async (record) => {
        records.push(record);
      }),
    };
    const childRequest = {
      closedBy: 'operator',
      createdTenantId: 'created-child',
      creationEvidenceReference: 'creation-evidence',
      governingAuthorityReference: 'authority',
      correlationId: 'request-correlation',
      traceId: 'request-trace',
      version: 2,
      classification: 'internal',
      auditReference: 'request-audit',
    };
    await recordTenantAudit({ ...event, reason: null, childRequest }, writer, {
      sanitize: vi.fn(),
    });
    expect(records[0]?.childRequest).toEqual(childRequest);
    expect(Object.isFrozen(records[0]?.childRequest)).toBe(true);
  });

  it('snapshots attribution before awaiting reason sanitization', async () => {
    const records: TenantAuditEvidence[] = [];
    const writer: AuditWriter<TenantAuditEvidence> = {
      append: vi.fn(async (record) => {
        records.push(record);
      }),
    };
    const input = { ...event, delegation: { ...delegation } };
    await recordTenantAudit(input, writer, {
      sanitize: async () => {
        input.actorId = 'changed';
        input.delegation.parentTenantId = 'changed';
        return '[REDACTED]';
      },
    });
    expect(records[0]).toMatchObject({
      actorId: 'parent-admin',
      delegation: { parentTenantId: 'parent' },
    });
  });

  it('does not silently discard a supplied reason when sanitization fails', async () => {
    const writer = { append: vi.fn().mockResolvedValue(undefined) };
    await expect(
      recordTenantAudit(event, writer, {
        sanitize: vi.fn().mockResolvedValue(null),
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(writer.append).not.toHaveBeenCalled();
  });
});
