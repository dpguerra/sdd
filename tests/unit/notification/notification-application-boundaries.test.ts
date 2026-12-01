import { describe, expect, it, vi } from 'vitest';
import {
  submitNotificationIntent,
  NotificationSubmissionInput,
} from '../../../src/contexts/notification/application/submit-notification-intent';
import {
  NotificationTemplate,
  validateNotificationTemplate,
} from '../../../src/contexts/notification/application/validate-notification-template';
import { certifyNotificationPrivateState } from '../../../src/contexts/notification/application/notification-operations';
import { RequestContext } from '../../../src/shared/application/security/request-context';

const context: RequestContext = {
  principal: { principalId: 'tenant-admin', sessionId: 'session-a' },
  scope: { kind: 'tenant', tenantId: 'tenant-a' },
  correlationId: 'correlation-a',
};

const input: NotificationSubmissionInput = {
  intentId: 'intent-a',
  idempotencyKey: 'idem-a',
  sourceContext: 'tenant-workflow',
  sourceModule: null,
  sourceCapability: 'send-update',
  scopeType: 'tenant',
  tenantId: 'tenant-a',
  logicalRecipientRef: 'recipient-a',
  purpose: 'workflow',
  notificationType: 'workflow-update',
  channel: 'EMAIL',
  templateId: 'template-a',
  templateVersion: '1.0.0',
  locale: 'en-US',
  parameters: { name: 'Alice' },
  classification: 'internal',
  actionTarget: null,
  actionContext: null,
  importance: null,
  semanticCategory: 'workflow',
  now: '2026-12-01T00:00:00.000Z',
};

const template: NotificationTemplate = {
  templateId: 'template-a',
  version: '1.0.0',
  scopeType: 'tenant',
  tenantId: 'tenant-a',
  classification: 'internal',
  lifecycle: 'active',
  parameters: { name: 'string', retries: 'number', urgent: 'boolean' },
  approvedActionTargets: ['safe-route'],
  locale: 'en-US',
};

describe('notification application boundary cases', () => {
  it('accepts and replays an identical intent without a second save', async () => {
    let saved:
      | Awaited<ReturnType<typeof submitNotificationIntent>>
      | null = null;
    const save = vi.fn(async (record) => {
      saved = record;
    });
    const store = {
      find: vi.fn(async () => saved),
      save,
    };
    const authorization = {
      authorize: vi.fn().mockResolvedValue({ allowed: true }),
    };
    const first = await submitNotificationIntent(context, input, authorization, store);
    const replay = await submitNotificationIntent(context, input, authorization, store);
    expect(replay).toBe(first);
    expect(save).toHaveBeenCalledOnce();
  });

  it('rejects changed idempotent fields and an empty identity', async () => {
    const existing = await submitNotificationIntent(
      context,
      input,
      { authorize: vi.fn().mockResolvedValue({ allowed: true }) },
      { find: async () => null, save: async () => undefined },
    );
    const authorization = {
      authorize: vi.fn().mockResolvedValue({ allowed: true }),
    };
    await expect(
      submitNotificationIntent(
        context,
        { ...input, purpose: 'changed' },
        authorization,
        { find: async () => existing, save: async () => undefined },
      ),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
    await expect(
      submitNotificationIntent(
        context,
        { ...input, idempotencyKey: ' ' },
        authorization,
        { find: async () => null, save: async () => undefined },
      ),
    ).rejects.toThrow(/idempotency identity/i);
  });

  it('validates template parameter types, undeclared inputs and action targets', () => {
    const valid = {
      scopeType: 'tenant' as const,
      tenantId: 'tenant-a',
      locale: 'en-US',
      parameters: { name: 'Alice', retries: 2, urgent: true },
      actionTarget: 'safe-route',
    };
    expect(() => validateNotificationTemplate(template, valid)).not.toThrow();
    expect(() =>
      validateNotificationTemplate(template, {
        ...valid,
        parameters: { ...valid.parameters, retries: '2' },
      }),
    ).toThrow(/Invalid notification parameter/);
    expect(() =>
      validateNotificationTemplate(template, {
        ...valid,
        parameters: { ...valid.parameters, extra: true },
      }),
    ).toThrow(/Undeclared notification parameter/);
    expect(() =>
      validateNotificationTemplate(template, {
        ...valid,
        actionTarget: 'unsafe-route',
      }),
    ).toThrow(/unsafe or unauthorized/);
  });

  it('certifies complete protected state and rejects incomplete scope', () => {
    expect(
      certifyNotificationPrivateState({
        intentId: 'intent-a',
        tenantId: 'tenant-a',
        scopeType: 'tenant',
        classification: 'internal',
        destinationRef: 'opaque:recipient-a',
        status: 'accepted',
        aes256EvidenceDeferred: false,
        secretMarker: null,
      }),
    ).toBe(true);
    expect(() =>
      certifyNotificationPrivateState({
        intentId: 'intent-a',
        tenantId: '',
        scopeType: 'tenant',
        classification: 'internal',
        destinationRef: null,
        status: 'accepted',
        aes256EvidenceDeferred: false,
        secretMarker: null,
      }),
    ).toThrow(/incomplete/i);
  });
});
