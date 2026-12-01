import { describe, expect, it } from 'vitest';
import { recordTenantAudit, TenantAuditEvidence } from '../../../src/contexts/audit/application/tenant-audit';
import { AuditWriter } from '../../../src/contexts/audit/application/ports/audit-writer';

const evidence: TenantAuditEvidence = {
  eventId: 'event-a', occurredAt: '2026-11-30T00:00:00Z', actorType: 'user', actorId: 'actor-a',
  action: 'tenant.user.updated', targetType: 'user', targetId: 'user-a', correlationId: 'corr-a',
  traceId: 'trace-a', scope: { kind: 'tenant', tenantId: 'tenant-a' }, outcome: 'accepted',
  reason: 'sensitive detail', delegation: null, childRequest: null,
};

describe('tenant audit application', () => {
  it('sanitizes reason and writes frozen tenant-scoped evidence', async () => {
    let saved: Readonly<TenantAuditEvidence> | undefined;
    const writer: AuditWriter<TenantAuditEvidence> = { append: async (entry) => { saved = entry; } };
    await recordTenantAudit(evidence, writer, { sanitize: async () => '[redacted]' });
    expect(saved).toMatchObject({ reason: '[redacted]', scope: { kind: 'tenant', tenantId: 'tenant-a' }, delegation: null, childRequest: null });
    expect(Object.isFrozen(saved)).toBe(true);
  });

  it('preserves null reason and normalizes platform scope', async () => {
    let saved: Readonly<TenantAuditEvidence> | undefined;
    await recordTenantAudit({ ...evidence, scope: { kind: 'platform' }, reason: null },
      { append: async (entry) => { saved = entry; } }, { sanitize: async (reason) => reason });
    expect(saved).toMatchObject({ scope: { kind: 'platform' }, reason: null });
  });

  it('rejects invalid timestamps, delegation attribution, child versions, and outcome', async () => {
    const writer: AuditWriter<TenantAuditEvidence> = { append: async () => undefined };
    const sanitizer = { sanitize: async (reason: string) => reason };
    await expect(recordTenantAudit({ ...evidence, occurredAt: 'bad' }, writer, sanitizer)).rejects.toThrow('Invalid audit timestamp.');
    await expect(recordTenantAudit({ ...evidence, delegation: { effectiveTenantId: 'other', parentTenantId: 'parent', parentActorId: 'actor-a', delegationGrantId: 'grant' } }, writer, sanitizer)).rejects.toThrow('Invalid delegated audit attribution.');
    await expect(recordTenantAudit({ ...evidence, childRequest: { closedBy: null, createdTenantId: null, creationEvidenceReference: null, governingAuthorityReference: null, correlationId: 'corr', traceId: 'trace', version: 0, classification: 'internal', auditReference: 'audit' } }, writer, sanitizer)).rejects.toThrow('Invalid child request audit version.');
    await expect(recordTenantAudit({ ...evidence, outcome: 'other' as 'accepted' }, writer, sanitizer)).rejects.toThrow('Invalid audit outcome.');
    await expect(recordTenantAudit({ ...evidence, childRequest: 'invalid' as never }, writer, sanitizer)).rejects.toThrow('Invalid child request audit attribution.');
    await expect(recordTenantAudit({ ...evidence, reason: 42 as never }, writer, sanitizer)).rejects.toThrow('Invalid audit reason.');
    await expect(recordTenantAudit({ ...evidence, scope: null as never }, writer, sanitizer)).rejects.toThrow('Audit scope must be tenant or platform.');
    await expect(recordTenantAudit({ ...evidence, scope: { kind: 'unknown' } as never }, writer, sanitizer)).rejects.toThrow('Audit scope must be tenant or platform.');
  });

  it('copies valid delegated child-request attribution into the audit record', async () => {
    let saved: Readonly<TenantAuditEvidence> | undefined;
    const writer: AuditWriter<TenantAuditEvidence> = { append: async (entry) => { saved = entry; } };
    await recordTenantAudit({
      ...evidence,
      delegation: { effectiveTenantId: 'tenant-a', parentTenantId: 'parent-a', parentActorId: 'actor-a', delegationGrantId: 'grant-a' },
      childRequest: { closedBy: 'actor-a', createdTenantId: 'child-a', creationEvidenceReference: 'created-a', governingAuthorityReference: 'board-a', correlationId: 'corr-child', traceId: 'trace-child', version: 2, classification: 'internal', auditReference: 'audit-child' },
    }, writer, { sanitize: async (reason) => `sanitized:${reason}` });
    expect(saved).toMatchObject({ delegation: { delegationGrantId: 'grant-a' }, childRequest: { createdTenantId: 'child-a', version: 2 }, reason: 'sanitized:sensitive detail' });
    expect(Object.isFrozen(saved?.delegation)).toBe(true);
    expect(Object.isFrozen(saved?.childRequest)).toBe(true);
  });
});
