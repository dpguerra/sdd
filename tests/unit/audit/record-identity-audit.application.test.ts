import { describe, expect, it } from 'vitest';
import { recordIdentityAudit } from '../../../src/contexts/audit/application/record-identity-audit';
import { AuditEvidence } from '../../../src/contexts/audit/application/ports/audit-writer';

const base: AuditEvidence = {
  eventId: 'event-a', occurredAt: '2026-11-30T00:00:00Z', actorId: 'actor-a',
  action: 'identity.user.updated', targetId: 'user-a', correlationId: 'corr-a',
  scope: { kind: 'tenant', tenantId: 'tenant-a' }, outcome: 'accepted',
};

describe('record identity audit', () => {
  it('applies tenant defaults and appends immutable evidence', async () => {
    let appended: Readonly<AuditEvidence> | undefined;
    await recordIdentityAudit({ append: async (event) => { appended = event; } }, base);
    expect(appended).toMatchObject({ actorType: 'user', targetType: 'identity', reason: null });
    expect(Object.isFrozen(appended)).toBe(true);
  });

  it('applies platform defaults and preserves explicit evidence fields', async () => {
    let appended: Readonly<AuditEvidence> | undefined;
    await recordIdentityAudit({ append: async (event) => { appended = event; } }, {
      ...base, scope: { kind: 'platform' }, actorType: 'service', targetType: 'session', reason: 'review',
    });
    expect(appended).toMatchObject({ actorType: 'service', targetType: 'session', reason: 'review' });
  });

  it('rejects incomplete tenant or platform evidence without appending', async () => {
    let calls = 0;
    const writer = { append: async () => { calls += 1; } };
    await expect(recordIdentityAudit(writer, { ...base, actorId: ' ' })).rejects.toThrow('Invalid identity audit evidence.');
    await expect(recordIdentityAudit(writer, { ...base, scope: { kind: 'platform' }, action: ' ' })).rejects.toThrow('Invalid identity audit evidence.');
    expect(calls).toBe(0);
  });
});
