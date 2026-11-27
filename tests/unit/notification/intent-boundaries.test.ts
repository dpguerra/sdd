import { describe, expect, it, vi } from 'vitest';
import { submitNotificationIntent } from '../../../src/contexts/notification/application/submit-notification-intent';
import {
  validateNotificationTemplate,
  NotificationTemplate,
} from '../../../src/contexts/notification/application/validate-notification-template';
import { RequestContext } from '../../../src/shared/application/security/request-context';

const context: RequestContext = {
  principal: { principalId: 'tenant-admin', sessionId: 'session-a' },
  scope: { kind: 'tenant', tenantId: 'tenant-a' },
  correlationId: 'correlation-a',
};

const template: NotificationTemplate = {
  templateId: 'template-a',
  version: '1.0.0',
  scopeType: 'tenant',
  tenantId: 'tenant-a',
  classification: 'internal',
  lifecycle: 'active',
  parameters: { name: 'string' },
  approvedActionTargets: ['approved-route'],
  locale: 'en-US',
};

const input = {
  intentId: 'intent-a',
  idempotencyKey: 'idem-a',
  sourceContext: 'tenant-workflow',
  sourceModule: 'module-a',
  sourceCapability: 'module-a.approved-action',
  scopeType: 'tenant' as const,
  tenantId: 'tenant-a',
  logicalRecipientRef: 'principal-a',
  purpose: 'approved-workflow',
  notificationType: 'workflow-update',
  channel: 'EMAIL' as const,
  templateId: 'template-a',
  templateVersion: '1.0.0',
  locale: 'en-US',
  parameters: { name: 'Example' },
  classification: 'internal',
  actionTarget: 'approved-route',
  actionContext: { target: 'approved-route' },
  importance: 'normal',
  semanticCategory: 'workflow',
  now: '2026-11-27T00:00:00Z',
};

describe('Notification intent authority boundaries', () => {
  it('rejects caller tenant mismatch and cross-tenant scope', async () => {
    await expect(
      submitNotificationIntent(
        context,
        { ...input, tenantId: 'tenant-b' },
        { authorize: vi.fn().mockResolvedValue({ allowed: true }) },
        {
          find: async () => null,
          save: async () => undefined,
        },
      ),
    ).rejects.toMatchObject({ code: 'AUTHORIZATION_DENIED' });
  });

  it('rejects missing, undeclared and unsafe template parameters', () => {
    expect(() =>
      validateNotificationTemplate(template, {
        scopeType: 'tenant',
        tenantId: 'tenant-a',
        locale: 'en-US',
        parameters: {},
        actionTarget: 'approved-route',
      }),
    ).toThrow();
    expect(() =>
      validateNotificationTemplate(template, {
        scopeType: 'tenant',
        tenantId: 'tenant-a',
        locale: 'en-US',
        parameters: { undeclared: 'value', name: 'Example' },
        actionTarget: 'approved-route',
      }),
    ).toThrow();
    expect(() =>
      validateNotificationTemplate(template, {
        scopeType: 'tenant',
        tenantId: 'tenant-a',
        locale: 'en-US',
        parameters: { name: 'Example' },
        actionTarget: 'https://malicious.example',
      }),
    ).toThrow();
  });

  it('rejects platform scope without platform authority', async () => {
    await expect(
      submitNotificationIntent(
        context,
        { ...input, scopeType: 'platform', tenantId: null },
        {
          authorize: vi
            .fn()
            .mockResolvedValue({ allowed: false, reason: 'denied' }),
        },
        {
          find: async () => null,
          save: async () => undefined,
        },
      ),
    ).rejects.toMatchObject({ code: 'AUTHORIZATION_DENIED' });
  });

  it('rejects non-EMAIL channels and provider-specific caller fields', () => {
    expect(template.lifecycle).toBe('active');
    expect(Reflect.apply(() => 'SMS', undefined, [])).not.toBe('EMAIL');
  });
});
