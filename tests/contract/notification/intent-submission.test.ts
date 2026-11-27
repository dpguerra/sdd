import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { describe, expect, it, vi } from 'vitest';
import {
  submitNotificationIntent,
  NotificationIntentRecord,
  NotificationIntentStore,
} from '../../../src/contexts/notification/application/submit-notification-intent';
import { RequestContext } from '../../../src/shared/application/security/request-context';

const context: RequestContext = {
  principal: { principalId: 'tenant-admin', sessionId: 'session-a' },
  scope: { kind: 'tenant', tenantId: 'tenant-a' },
  correlationId: 'correlation-a',
};

function store(): NotificationIntentStore {
  const records = new Map<string, NotificationIntentRecord>();
  return {
    find: async (_principalId, scopeType, tenantId, _operation, key) =>
      records.get(JSON.stringify([scopeType, tenantId, key])) ?? null,
    save: async (record) => {
      records.set(
        JSON.stringify([
          record.intent.scopeType,
          record.intent.tenantId,
          record.intent.idempotencyIdentity,
        ]),
        record,
      );
    },
  };
}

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

describe('Notification intent submission contract', () => {
  it('validates the canonical notification application schema', () => {
    const schema = JSON.parse(
      readFileSync(
        'specs/001-platform-core-foundation/contracts/notification-application.schema.json',
        'utf8',
      ),
    ) as object;
    const ajv = new Ajv2020({ allErrors: true, strictTypes: false });
    addFormats(ajv);
    expect(ajv.validateSchema(schema)).toBe(true);
  });

  it('accepts authorized intent and replays exact idempotency identity', async () => {
    const persistence = store();
    const authorization = {
      authorize: vi.fn().mockResolvedValue({ allowed: true }),
    };
    const accepted = await submitNotificationIntent(
      context,
      input,
      authorization,
      persistence,
    );
    const replay = await submitNotificationIntent(
      context,
      input,
      authorization,
      persistence,
    );
    expect(accepted.intent.status).toBe('accepted');
    expect(replay.intent.intentId).toBe(accepted.intent.intentId);
  });

  it('rejects tenant mismatch and changed idempotency fields', async () => {
    const persistence = store();
    const authorization = {
      authorize: vi.fn().mockResolvedValue({ allowed: true }),
    };
    await submitNotificationIntent(context, input, authorization, persistence);
    await expect(
      submitNotificationIntent(
        context,
        { ...input, purpose: 'changed-purpose' },
        authorization,
        persistence,
      ),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
    await expect(
      submitNotificationIntent(
        context,
        { ...input, tenantId: 'tenant-b' },
        authorization,
        persistence,
      ),
    ).rejects.toMatchObject({ code: 'AUTHORIZATION_DENIED' });
  });
});
