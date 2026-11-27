import { describe, expect, it, vi } from 'vitest';
import {
  authorizeEventDelivery,
  EventDelivery,
} from '../../../src/contexts/event-bus/application/validate-event-context';

describe('US4 authorization and observability boundaries', () => {
  it('preserves authorization and audit when an event enters an application capability', async () => {
    const delivery: EventDelivery = {
      eventId: 'event-a',
      subscriptionId: 'subscription-a',
      subscriberModuleId: 'module-b',
      tenantId: 'tenant-a',
      status: 'pending',
      attemptCount: 1,
      nextAttemptAt: null,
      lastError: null,
      assignedAt: '2026-11-27T00:00:00Z',
      processedAt: null,
    };
    const audit = vi.fn(async () => undefined);
    await expect(
      authorizeEventDelivery(
        delivery,
        'tenant-a',
        {
          authorize: async () => ({ allowed: true }),
        },
        audit,
        'correlation-a',
      ),
    ).resolves.toMatchObject({ tenantId: 'tenant-a' });
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        eventId: 'event-a',
        tenantId: 'tenant-a',
        outcome: 'accepted',
        correlationId: 'correlation-a',
      }),
    );
  });

  it('records denial without applying the delivery', async () => {
    const delivery: EventDelivery = {
      eventId: 'event-a',
      subscriptionId: 'subscription-a',
      subscriberModuleId: 'module-b',
      tenantId: 'tenant-a',
      status: 'pending',
      attemptCount: 1,
      nextAttemptAt: null,
      lastError: null,
      assignedAt: '2026-11-27T00:00:00Z',
      processedAt: null,
    };
    const audit = vi.fn(async () => undefined);
    await expect(
      authorizeEventDelivery(
        delivery,
        'tenant-a',
        {
          authorize: async () => ({
            allowed: false,
            reason: 'policy denied',
          }),
        },
        audit,
        'correlation-a',
      ),
    ).rejects.toMatchObject({ code: 'AUTHORIZATION_DENIED' });
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: 'denied' }),
    );
  });
});
