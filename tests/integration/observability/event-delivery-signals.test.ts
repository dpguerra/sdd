import { describe, expect, it } from 'vitest';
import { validateEventDeliveryContext } from '../../../src/contexts/event-bus/application/validate-event-context';

describe('tenant-safe event delivery signals', () => {
  it('computes tenant-safe delivery visibility with attempt and outcome facts', () => {
    const view = validateEventDeliveryContext(
      'tenant-a',
      'tenant-a',
      'tenant-a',
      {
        eventId: 'event-a',
        subscriptionId: 'subscription-a',
        subscriberModuleId: 'module-a',
        tenantId: 'tenant-a',
        status: 'retryable',
        attemptCount: 2,
        nextAttemptAt: '2026-11-27T00:00:10Z',
        lastError: 'provider_throttled',
        assignedAt: '2026-11-27T00:00:00Z',
        processedAt: null,
      },
    );
    expect(view.attemptCount).toBe(2);
    expect(view.status).toBe('retryable');
  });

  it('rejects mismatched tenant delivery visibility', () => {
    expect(() =>
      validateEventDeliveryContext(
        'tenant-a',
        'tenant-b',
        'tenant-a',
        {
          eventId: 'event-b',
          subscriptionId: 'subscription-b',
          subscriberModuleId: 'module-b',
          tenantId: 'tenant-a',
          status: 'pending',
          attemptCount: 0,
          nextAttemptAt: null,
          lastError: null,
          assignedAt: '2026-11-27T00:00:00Z',
          processedAt: null,
        },
      ),
    ).toThrow();
  });
});
