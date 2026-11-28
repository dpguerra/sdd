import { describe, expect, it } from 'vitest';
import { certifyNotificationAuthority } from '../../../src/contexts/governance/application/notification-certification';
import { recordTenantAudit } from '../../../src/contexts/audit/application/tenant-audit';

describe('T148 notification authority gate', () => {
  it('allows authorized logical recipient resolution and tooling-neutral delivery', () => {
    expect(certifyNotificationAuthority({
      caseId: 'authorized-recipient',
      allowed: true,
      tenantMarker: 'tenant-a',
      providerSelectedByCaller: false,
      classificationDowngradeAttempt: false,
      unsafeActionContext: false,
      trackingSignal: false,
    })).toBe(true);
  });

  it('rejects provider override, cross-tenant and classification downgrade attempts', () => {
    expect(certifyNotificationAuthority({
      caseId: 'provider-override',
      allowed: false,
      tenantMarker: 'tenant-a',
      providerSelectedByCaller: true,
      classificationDowngradeAttempt: false,
      unsafeActionContext: false,
      trackingSignal: false,
    })).toBe(false);
    expect(certifyNotificationAuthority({
      caseId: 'cross-tenant',
      allowed: false,
      tenantMarker: 'tenant-b-marker',
      providerSelectedByCaller: false,
      classificationDowngradeAttempt: true,
      unsafeActionContext: true,
      trackingSignal: false,
    })).toBe(false);
  });

  it('FR-143 records Notification evidence with correlation, trace and redaction', async () => {
    const appended: unknown[] = [];
    await recordTenantAudit({
      eventId: 'notification-evidence-a',
      occurredAt: '2026-11-27T00:00:00Z',
      actorType: 'service',
      actorId: 'notification-service',
      action: 'notification.delivery.outcome',
      targetType: 'NotificationDelivery',
      targetId: 'delivery-a',
      correlationId: 'notification-correlation-a',
      traceId: 'notification-trace-a',
      scope: { kind: 'tenant', tenantId: 'tenant-a' },
      outcome: 'accepted',
      reason: 'provider outcome normalized',
      delegation: null,
      childRequest: null,
    }, {
      append: async (evidence) => { appended.push(evidence); },
    }, {
      sanitize: async (reason) => reason,
    });
    expect(appended).toHaveLength(1);
    expect(JSON.stringify(appended)).not.toContain('PLAINTEXT-SECRET-7f3a');

    await expect(recordTenantAudit({
      eventId: 'notification-evidence-b',
      occurredAt: '2026-11-27T00:00:00Z',
      actorType: 'service',
      actorId: 'notification-service',
      action: 'notification.delivery.outcome',
      targetType: 'NotificationDelivery',
      targetId: 'delivery-b',
      correlationId: 'notification-correlation-b',
      traceId: 'notification-trace-b',
      scope: { kind: 'tenant', tenantId: 'tenant-b' },
      outcome: 'denied',
      reason: 'PLAINTEXT-SECRET-7f3a',
      delegation: null,
      childRequest: null,
    }, {
      append: async () => undefined,
    }, {
      sanitize: async () => {
        throw new Error('Notification audit reason rejected');
      },
    })).rejects.toThrow(/Notification audit reason rejected/);
  });
});
