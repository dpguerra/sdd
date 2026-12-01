import { describe, expect, it } from 'vitest';
import { createNotificationIntent, NotificationIntentError, NotificationIntentInput } from '../../../src/contexts/notification/domain/notification-intent';

const input: NotificationIntentInput = {
  intentId: 'intent-a', idempotencyIdentity: 'idem-a', sourceContext: 'tenant', sourceModule: null,
  sourceCapability: 'tenant.notify', requestingPrincipalRef: 'principal-a', scopeType: 'tenant', tenantId: 'tenant-a',
  logicalRecipientRef: 'recipient-a', purpose: 'workflow', notificationType: 'update', requestedChannel: 'EMAIL',
  templateId: 'template-a', templateVersion: '1.0.0', locale: 'en-US', validatedParameters: { name: 'A' },
  classification: 'internal', actionContext: { target: 'view' }, correlationId: 'corr-a', traceContext: null,
  createdAt: '2026-11-30T00:00:00Z', importance: null, semanticCategory: 'workflow',
};

describe('notification intent domain', () => {
  it('constructs a typed error and rejects missing required identity', () => {
    expect(new NotificationIntentError('bad').code).toBe('NOTIFICATION_INTENT_VIOLATION');
    expect(() => createNotificationIntent({ ...input, intentId: ' ' })).toThrow('NotificationIntent.intentId is required.');
  });

  it('rejects incompatible scope/channel and invalid creation time', () => {
    expect(() => createNotificationIntent({ ...input, requestedChannel: 'SMS' as 'EMAIL' })).toThrow('NotificationIntent scope or channel is invalid.');
    expect(() => createNotificationIntent({ ...input, scopeType: 'platform', tenantId: 'tenant-a' })).toThrow('NotificationIntent scope or channel is invalid.');
    expect(() => createNotificationIntent({ ...input, scopeType: 'platform', tenantId: null, createdAt: 'bad' })).toThrow('NotificationIntent createdAt is invalid.');
  });

  it('accepts valid intent and freezes copied parameters and action context', () => {
    const intent = createNotificationIntent(input);
    expect(intent.status).toBe('accepted');
    expect(Object.isFrozen(intent.validatedParameters)).toBe(true);
    expect(Object.isFrozen(intent.actionContext)).toBe(true);
    expect(intent).not.toBe(input);
    expect(createNotificationIntent({ ...input, actionContext: null }).actionContext).toBeNull();
  });
});
