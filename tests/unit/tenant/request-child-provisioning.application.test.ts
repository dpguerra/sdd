import { describe, expect, it } from 'vitest';
import {
  closeChildProvisioning, ChildProvisioningRequestRecord, ChildProvisioningStore,
  parseChildProvisioningIntent, submitChildProvisioning, withdrawChildProvisioning,
} from '../../../src/contexts/tenant/application/request-child-provisioning';
import { RequestContext } from '../../../src/shared/application/security/request-context';

const context: RequestContext = {
  principal: { principalId: 'admin-a', sessionId: 'session-a' },
  scope: { kind: 'tenant', tenantId: 'parent-a' }, correlationId: 'corr-a',
};
const intent = { proposedName: 'Child', proposedSlug: 'child', idempotencyKey: 'key-a', requestReason: 'growth' };
const record: ChildProvisioningRequestRecord = {
  requestId: 'request-a', parentTenantId: 'parent-a', requesterUserId: 'admin-a',
  proposedName: 'Child', proposedSlug: 'child', requestReason: 'growth', idempotencyKey: 'key-a',
  idempotencyIdentity: '{"proposedName":"Child","proposedSlug":"child","requestReason":"growth"}',
  status: 'received', creationAuthorized: false, submittedAt: '2026-11-30T00:00:00Z',
  correlationId: 'corr-a', traceId: 'corr-a', version: 1, classification: 'internal', auditReference: 'child-request:corr-a',
};
function authority(allowed = true) { return { authorize: async () => allowed }; }
function store(options: { loaded?: ChildProvisioningRequestRecord | null; submitOutcome?: 'accepted' | 'replay' | 'conflict'; closeOutcome?: 'closed' | 'lost' | 'wrong_state' } = {}) {
  const state: { loaded: ChildProvisioningRequestRecord | null; submitted?: ChildProvisioningRequestRecord; closed?: ChildProvisioningRequestRecord } = { loaded: options.loaded === undefined ? record : options.loaded };
  const port: ChildProvisioningStore = {
    submit: async (entry) => { state.submitted = entry; return options.submitOutcome === 'conflict' ? { outcome: 'conflict', fingerprint: 'different' } : { outcome: options.submitOutcome ?? 'accepted', record: entry }; },
    load: async () => state.loaded,
    close: async (_id, _version, entry) => { state.closed = entry; return options.closeOutcome === 'lost' ? { outcome: 'lost' } : options.closeOutcome === 'wrong_state' ? { outcome: 'wrong_state' } : { outcome: 'closed', record: entry }; },
  };
  return { port, state };
}
const clock = { now: () => '2026-11-30T01:00:00Z' };

describe('child provisioning application', () => {
  it('parses plain records, including null prototypes, and rejects invalid shapes', () => {
    const nullPrototype = Object.assign(Object.create(null) as object, { proposedName: 'Child', proposedSlug: 'child', idempotencyKey: 'key' });
    expect(parseChildProvisioningIntent(nullPrototype)).toMatchObject({ proposedSlug: 'child' });
    expect(Object.isFrozen(parseChildProvisioningIntent(intent))).toBe(true);
    expect(() => parseChildProvisioningIntent(null)).toThrow('Child provisioning intent must be an object.');
    expect(() => parseChildProvisioningIntent([])).toThrow('Child provisioning intent must be an object.');
    expect(() => parseChildProvisioningIntent({ ...intent, extra: true })).toThrow('Invalid child provisioning intent.');
    expect(() => parseChildProvisioningIntent({ ...intent, requestReason: '' })).toThrow('Invalid child provisioning intent.');
  });

  it('submits accepted/replayed requests and rejects unauthorized or conflicting submissions', async () => {
    const accepted = store();
    await expect(submitChildProvisioning(context, intent, authority(), accepted.port, clock))
      .resolves.toMatchObject({ status: 'received', parentTenantId: 'parent-a', requestReason: 'growth' });
    expect(accepted.state.submitted).toMatchObject({ creationAuthorized: false, traceId: 'corr-a' });
    const replay = store({ submitOutcome: 'replay' });
    await expect(submitChildProvisioning(context, intent, authority(), replay.port, clock)).resolves.toMatchObject({ status: 'received' });
    await expect(submitChildProvisioning(context, intent, authority(false), accepted.port, clock)).rejects.toThrow('Child provisioning is not authorized.');
    await expect(submitChildProvisioning({ ...context, scope: { kind: 'platform' } }, intent, authority(), accepted.port, clock)).rejects.toThrow('Child provisioning requires tenant authority.');
    await expect(submitChildProvisioning(context, intent, authority(), store({ submitOutcome: 'conflict' }).port, clock)).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
  });

  it('withdraws only an open request owned by the caller and reports persistence races', async () => {
    const closed = store();
    await expect(withdrawChildProvisioning(context, 'request-a', authority(), closed.port, clock))
      .resolves.toMatchObject({ closureOutcome: 'withdrawn', version: 2 });
    expect(closed.state.closed?.closedBy).toBe('admin-a');
    await expect(withdrawChildProvisioning(context, 'request-a', authority(), store({ loaded: null }).port, clock)).rejects.toMatchObject({ code: 'REQUEST_NOT_FOUND' });
    await expect(withdrawChildProvisioning(context, 'request-a', authority(false), store().port, clock)).rejects.toThrow('Withdrawal is not authorized.');
    await expect(withdrawChildProvisioning(context, 'request-a', authority(), store({ loaded: { ...record, status: 'closed' } }).port, clock)).rejects.toMatchObject({ code: 'REQUEST_ALREADY_CLOSED' });
    await expect(withdrawChildProvisioning({ ...context, principal: { ...context.principal, principalId: 'other' } }, 'request-a', authority(), store().port, clock)).rejects.toThrow('Request authority no longer matches.');
    await expect(withdrawChildProvisioning(context, 'request-a', authority(), store({ closeOutcome: 'lost' }).port, clock)).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(withdrawChildProvisioning(context, 'request-a', authority(), store({ closeOutcome: 'wrong_state' }).port, clock)).rejects.toMatchObject({ code: 'REQUEST_ALREADY_CLOSED' });
  });

  it('closes governed outcomes with evidence and rejects mismatched evidence or races', async () => {
    await expect(closeChildProvisioning(context, 'request-a', 'not_approved', { kind: 'not_approved', authorityReference: 'decision' }, authority(false), store().port, clock)).rejects.toThrow('Closure is not authorized.');
    const notApproved = store();
    await expect(closeChildProvisioning(context, 'request-a', 'not_approved', { kind: 'not_approved', authorityReference: 'board-decision' }, authority(), notApproved.port, clock))
      .resolves.toMatchObject({ closureOutcome: 'not_approved', governingAuthorityReference: 'board-decision' });
    const fulfilled = store();
    await expect(closeChildProvisioning(context, 'request-a', 'fulfilled', { kind: 'fulfilled', authorityReference: 'approval-a', createdTenantId: 'child-a', creationEvidenceReference: 'creation-a' }, authority(), fulfilled.port, clock))
      .resolves.toMatchObject({ createdTenantId: 'child-a', creationOperation: 'createTenant', creationAuthority: 'platform_operator' });
    await expect(closeChildProvisioning(context, 'request-a', 'fulfilled', { kind: 'not_approved', authorityReference: 'approval-a' }, authority(), store().port, clock)).rejects.toThrow('FULFILLED requires authoritative creation evidence.');
    await expect(closeChildProvisioning(context, 'request-a', 'not_approved', { kind: 'fulfilled', authorityReference: 'approval-a', createdTenantId: 'child-a', creationEvidenceReference: 'creation-a' }, authority(), store().port, clock)).rejects.toThrow('NOT_APPROVED requires a governed request outcome.');
    await expect(closeChildProvisioning(context, 'request-a', 'not_approved', { kind: 'not_approved', authorityReference: ' ' }, authority(), store().port, clock)).rejects.toThrow('governingAuthorityReference must be a non-empty string.');
    await expect(closeChildProvisioning(context, 'request-a', 'not_approved', { kind: 'not_approved', authorityReference: 'decision' }, authority(), store({ closeOutcome: 'lost' }).port, clock)).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(closeChildProvisioning(context, 'request-a', 'not_approved', { kind: 'not_approved', authorityReference: 'decision' }, authority(), store({ closeOutcome: 'wrong_state' }).port, clock)).rejects.toMatchObject({ code: 'REQUEST_ALREADY_CLOSED' });
    await expect(closeChildProvisioning(context, 'request-a', 'not_approved', { kind: 'not_approved', authorityReference: 'decision' }, authority(), store({ loaded: { ...record, status: 'closed' } }).port, clock)).rejects.toMatchObject({ code: 'REQUEST_ALREADY_CLOSED' });
  });
});
