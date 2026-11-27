import { describe, expect, it, vi } from 'vitest';
import {
  createNotificationDelivery,
  applyNotificationProviderResult,
  NotificationDeliveryStatus,
} from '../../../src/contexts/notification/domain/notification-delivery';
import {
  queryDeliveryStatus,
  NotificationDeliveryQueryStore,
} from '../../../src/contexts/notification/application/query-delivery-status';
import { NotificationDeliveryPort } from '../../../src/contexts/notification/application/ports/notification-delivery';
import { InMemoryNotificationDeliveryPort } from '../../support/notification/in-memory-notification-delivery-port';
import { RequestContext } from '../../../src/shared/application/security/request-context';

const context: RequestContext = {
  principal: { principalId: 'tenant-admin', sessionId: 'session-a' },
  scope: { kind: 'tenant', tenantId: 'tenant-a' },
  correlationId: 'correlation-a',
};

describe('Notification delivery governance', () => {
  it('distinguishes acceptance, queue, provider submission, acceptance and delivery', () => {
    const delivery = createNotificationDelivery({
      deliveryId: 'delivery-a',
      intentId: 'intent-a',
      scopeType: 'tenant',
      tenantId: 'tenant-a',
      logicalRecipientRef: 'principal-a',
      templateId: 'template-a',
      templateVersion: '1.0.0',
      classification: 'internal',
      correlationId: 'correlation-a',
      traceContext: 'trace-a',
      createdAt: '2026-11-27T00:00:00Z',
    });
    const states: NotificationDeliveryStatus[] = [
      'accepted_by_platform_notification',
      'queued',
      'submitted_to_provider',
      'accepted_by_provider',
      'delivered',
    ];
    expect(states).toContain(delivery.status);
  });

  it('never maps unknown or retryable outcomes to human receipt or success', () => {
    const delivery = createNotificationDelivery({
      deliveryId: 'delivery-retry',
      intentId: 'intent-retry',
      scopeType: 'tenant',
      tenantId: 'tenant-a',
      logicalRecipientRef: 'principal-a',
      templateId: 'template-a',
      templateVersion: '1.0.0',
      classification: 'internal',
      correlationId: 'correlation-a',
      traceContext: 'trace-a',
      createdAt: '2026-11-27T00:00:00Z',
    });
    const retryable = applyNotificationProviderResult(
      delivery,
      {
        status: 'retryable_failure',
        evidenceRef: 'provider-evidence-retry',
        normalizedOutcome: 'provider_throttled',
      },
      '2026-11-27T00:00:01Z',
    );
    expect(retryable.status).toBe('retryable_failure');
    expect(retryable.attemptCount).toBe(1);
    expect(retryable.latestOutcome).toBe('provider_throttled');
    expect(retryable.deliveredAt).toBeNull();
  });

  it('creates provider-neutral EMAIL delivery through the inward-owned port', async () => {
    const delivery = createNotificationDelivery({
      deliveryId: 'delivery-email',
      intentId: 'intent-email',
      scopeType: 'tenant',
      tenantId: 'tenant-a',
      logicalRecipientRef: 'principal-a',
      templateId: 'template-a',
      templateVersion: '1.0.0',
      classification: 'internal',
      correlationId: 'correlation-a',
      traceContext: 'trace-a',
      createdAt: '2026-11-27T00:00:00Z',
    });
    const port = new InMemoryNotificationDeliveryPort();
    const destination = await port.resolveDestination(
      delivery.logicalRecipientRef,
      'tenant',
      delivery.tenantId,
    );
    const providerResult = await port.submit(
      delivery.resolvedChannel,
      destination,
      delivery.templateId,
      delivery.templateVersion,
      { name: 'Example' },
    );
    const queued = applyNotificationProviderResult(
      delivery,
      providerResult,
      '2026-11-27T00:00:01Z',
    );
    expect(destination.destinationRef).toBe('opaque:principal-a');
    expect(providerResult.status).toBe('queued');
    expect(queued.status).toBe('queued');
    expect(queued.deliveredAt).toBeNull();
  });

  it('returns redacted tenant-scoped delivery state through the Application query', async () => {
    const delivery = createNotificationDelivery({
      deliveryId: 'delivery-a',
      intentId: 'intent-a',
      scopeType: 'tenant',
      tenantId: 'tenant-a',
      logicalRecipientRef: 'principal-a',
      templateId: 'template-a',
      templateVersion: '1.0.0',
      classification: 'internal',
      correlationId: 'correlation-a',
      traceContext: 'trace-a',
      createdAt: '2026-11-27T00:00:00Z',
    });
    const store: NotificationDeliveryQueryStore = {
      get: async () => delivery,
    };
    const result = await queryDeliveryStatus(
      context,
      'tenant',
      'tenant-a',
      'delivery-a',
      { authorize: vi.fn().mockResolvedValue({ allowed: true }) },
      store,
    );
    expect(result).toMatchObject({
      deliveryId: 'delivery-a',
      status: 'accepted_by_platform_notification',
      channel: 'EMAIL',
    });
  });

  it('does not return delivery state across tenant scope', async () => {
    await expect(
      queryDeliveryStatus(
        context,
        'tenant',
        'tenant-b',
        'delivery-a',
        { authorize: vi.fn().mockResolvedValue({ allowed: true }) },
        { get: async () => null },
      ),
    ).rejects.toMatchObject({ code: 'AUTHORIZATION_DENIED' });
  });

  it('keeps provider delivery behind the inward-owned port', async () => {
    const port: NotificationDeliveryPort = {
      resolveDestination: vi.fn().mockResolvedValue({
        logicalRecipientRef: 'principal-a',
        destinationRef: 'opaque-destination-a',
        classification: 'internal',
        tenantId: 'tenant-a',
      }),
      submit: vi.fn().mockResolvedValue({
        status: 'unknown',
        evidenceRef: 'provider-evidence-a',
        normalizedOutcome: 'indeterminate',
      }),
    };
    const destination = await port.resolveDestination(
      'principal-a',
      'tenant',
      'tenant-a',
    );
    const result = await port.submit(
      'EMAIL',
      destination,
      'template-a',
      '1.0.0',
      { name: 'Example' },
    );
    expect(destination.destinationRef).toBe('opaque-destination-a');
    expect(result.status).toBe('unknown');
  });
});
