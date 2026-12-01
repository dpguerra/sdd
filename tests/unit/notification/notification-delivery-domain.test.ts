import { describe, expect, it } from 'vitest';
import {
  applyNotificationProviderResult,
  createNotificationDelivery,
  NotificationDelivery,
  NotificationDeliveryError,
} from '../../../src/contexts/notification/domain/notification-delivery';

const input = {
  deliveryId: 'delivery-a',
  intentId: 'intent-a',
  scopeType: 'tenant' as const,
  tenantId: 'tenant-a',
  logicalRecipientRef: 'principal-a',
  templateId: 'template-a',
  templateVersion: '1.0.0',
  classification: 'internal',
  correlationId: 'corr-a',
  traceContext: null,
  createdAt: '2026-11-30T00:00:00Z',
};

const delivery: NotificationDelivery = createNotificationDelivery(input);

describe('notification delivery domain', () => {
  it('constructs typed delivery errors and rejects blank identity fields', () => {
    const error = new NotificationDeliveryError('failure');
    expect(error.code).toBe('NOTIFICATION_DELIVERY_VIOLATION');
    expect(() => createNotificationDelivery({ ...input, deliveryId: ' ' }))
      .toThrow('NotificationDelivery.deliveryId is required.');
  });

  it('rejects invalid scope and timestamps', () => {
    expect(() => createNotificationDelivery({ ...input, tenantId: ' ' }))
      .toThrow('NotificationDelivery scope is invalid.');
    expect(() => createNotificationDelivery({ ...input, scopeType: 'platform', tenantId: 'tenant-a' }))
      .toThrow('NotificationDelivery scope is invalid.');
    expect(() => createNotificationDelivery({ ...input, scopeType: 'platform', tenantId: null, createdAt: 'bad' }))
      .toThrow('NotificationDelivery createdAt is invalid.');
  });

  it('requires provider evidence and a valid outcome timestamp', () => {
    expect(() => applyNotificationProviderResult(delivery, {
      status: 'delivered', evidenceRef: ' ', normalizedOutcome: 'ok',
    }, input.createdAt)).toThrow('Provider outcome requires evidence.');
    expect(() => applyNotificationProviderResult(delivery, {
      status: 'delivered', evidenceRef: 'evidence-a', normalizedOutcome: ' ',
    }, input.createdAt)).toThrow('Provider outcome requires normalized evidence.');
    expect(() => applyNotificationProviderResult(delivery, {
      status: 'delivered', evidenceRef: 'evidence-a', normalizedOutcome: 'ok',
    }, 'bad')).toThrow('Notification delivery outcome timestamp is invalid.');
  });

  it.each([
    ['queued', 'queued'],
    ['submitted', 'submitted_to_provider'],
    ['accepted', 'accepted_by_provider'],
    ['delivered', 'delivered'],
    ['retryable_failure', 'retryable_failure'],
    ['terminal_failure', 'terminal_failure'],
    ['unknown', 'unknown'],
  ] as const)('applies provider status %s and records observable outcome', (status, expected) => {
    const changed = applyNotificationProviderResult(delivery, {
      status, evidenceRef: 'evidence-a', normalizedOutcome: `result-${status}`,
    }, '2026-11-30T01:00:00Z');
    expect(changed.status).toBe(expected);
    expect(changed.attemptCount).toBe(1);
    expect(changed.latestOutcome).toBe(`result-${status}`);
    expect(changed.latestOutcomeAt).toBe('2026-11-30T01:00:00Z');
  });
});
