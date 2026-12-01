import { describe, expect, it } from 'vitest';
import { queryDeliveryStatus, NotificationDeliveryQueryStore } from '../../../src/contexts/notification/application/query-delivery-status';
import { createNotificationDelivery } from '../../../src/contexts/notification/domain/notification-delivery';
import { RequestContext } from '../../../src/shared/application/security/request-context';

const tenantContext: RequestContext = { principal: { principalId: 'admin-a', sessionId: 'session-a' }, scope: { kind: 'tenant', tenantId: 'tenant-a' }, correlationId: 'corr-a' };
const platformContext: RequestContext = { ...tenantContext, scope: { kind: 'platform' } };
const delivery = {
  ...createNotificationDelivery({ deliveryId: 'delivery-a', intentId: 'intent-a', scopeType: 'tenant', tenantId: 'tenant-a', logicalRecipientRef: 'recipient-a', templateId: 'template-a', templateVersion: '1.0.0', classification: 'internal', correlationId: 'corr-a', traceContext: 'trace-a', createdAt: '2026-11-30T00:00:00Z' }),
  latestOutcome: 'accepted', attemptCount: 1, evidenceRef: 'evidence-a',
};
const allowed = { authorize: async () => ({ allowed: true as const }) };

describe('notification delivery status query', () => {
  it('returns an immutable redacted view for an authorized tenant', async () => {
    let requested: readonly unknown[] | undefined;
    const store: NotificationDeliveryQueryStore = { get: async (...args) => { requested = args; return delivery; } };
    const result = await queryDeliveryStatus(tenantContext, 'tenant', 'tenant-a', 'delivery-a', allowed, store);
    expect(requested).toEqual(['tenant', 'tenant-a', 'delivery-a']);
    expect(result).toMatchObject({ deliveryId: 'delivery-a', status: 'accepted_by_platform_notification', correlationId: 'corr-a', evidenceRef: 'evidence-a' });
    expect(result).not.toHaveProperty('destinationRef');
    expect(Object.isFrozen(result)).toBe(true);
  });

  it('returns null when no delivery exists and validates caller scope and id', async () => {
    const empty: NotificationDeliveryQueryStore = { get: async () => null };
    await expect(queryDeliveryStatus(tenantContext, 'tenant', 'tenant-a', 'missing', allowed, empty)).resolves.toBeNull();
    await expect(queryDeliveryStatus(tenantContext, 'tenant', 'tenant-b', 'delivery-a', allowed, empty)).rejects.toThrow('Notification delivery scope mismatches trusted tenant.');
    await expect(queryDeliveryStatus(tenantContext, 'platform', null, 'delivery-a', allowed, empty)).rejects.toThrow('Notification platform status requires platform authority.');
    await expect(queryDeliveryStatus(tenantContext, 'tenant', 'tenant-a', ' ', allowed, empty)).rejects.toThrow('Delivery id is required.');
  });

  it('rejects denied access and records stored delivery scope mismatches', async () => {
    const empty: NotificationDeliveryQueryStore = { get: async () => null };
    await expect(queryDeliveryStatus(tenantContext, 'tenant', 'tenant-a', 'delivery-a', { authorize: async () => ({ allowed: false as const, reason: 'denied' }) }, empty)).rejects.toThrow('The requested action is not authorized.');
    const wrongScope: NotificationDeliveryQueryStore = { get: async () => ({ ...delivery, tenantId: 'tenant-b' }) };
    await expect(queryDeliveryStatus(tenantContext, 'tenant', 'tenant-a', 'delivery-a', allowed, wrongScope)).rejects.toThrow('Notification delivery is outside the authorized scope.');
    await expect(queryDeliveryStatus(platformContext, 'platform', null, 'delivery-a', allowed, { get: async () => ({ ...delivery, scopeType: 'platform', tenantId: null }) })).resolves.toMatchObject({ scopeType: 'platform', tenantId: null });
  });
});
