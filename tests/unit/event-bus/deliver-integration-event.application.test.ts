import { describe, expect, it } from 'vitest';
import { deliverIntegrationEvent } from '../../../src/contexts/event-bus/application/deliver-integration-event';
import { EventDelivery } from '../../../src/contexts/event-bus/application/validate-event-context';
import { ProcessedEvent } from '../../../src/contexts/event-bus/application/ports/inbox';

const delivery: EventDelivery = {
  eventId: 'event-a', subscriptionId: 'subscription-a', subscriberModuleId: 'module-b',
  tenantId: 'tenant-a', status: 'pending', attemptCount: 0, nextAttemptAt: null,
  lastError: null, assignedAt: '2026-11-30T00:00:00Z', processedAt: null,
};

describe('deliver integration event inbox flow', () => {
  it('returns duplicate when the inbox already contains the delivery', async () => {
    const writes: ProcessedEvent[] = [];
    await expect(deliverIntegrationEvent(delivery, 'tenant-a', {
      hasProcessed: async () => true,
      recordProcessed: async (event) => { writes.push(event); return 'recorded'; },
    }, '2026-11-30T01:00:00Z')).resolves.toBe('duplicate');
    expect(writes).toHaveLength(0);
  });

  it('records a new event with tenant-bound identity and returns delivered', async () => {
    let recorded: ProcessedEvent | undefined;
    await expect(deliverIntegrationEvent(delivery, 'tenant-a', {
      hasProcessed: async (subscriptionId, eventId, tenantId) => {
        expect([subscriptionId, eventId, tenantId]).toEqual(['subscription-a', 'event-a', 'tenant-a']);
        return false;
      },
      recordProcessed: async (event) => { recorded = event; return 'recorded'; },
    }, '2026-11-30T01:00:00Z')).resolves.toBe('delivered');
    expect(recorded).toMatchObject({ subscriptionId: 'subscription-a', subscriberModuleId: 'module-b', eventId: 'event-a', tenantId: 'tenant-a', effectReference: null });
  });

  it('returns duplicate for an inbox race and rejects invalid tenant or timestamp', async () => {
    const inbox = { hasProcessed: async () => false, recordProcessed: async () => 'duplicate' as const };
    await expect(deliverIntegrationEvent(delivery, 'tenant-a', inbox, '2026-11-30T01:00:00Z')).resolves.toBe('duplicate');
    await expect(deliverIntegrationEvent(delivery, 'tenant-b', inbox, '2026-11-30T01:00:00Z')).rejects.toThrow('Event delivery tenant context is unauthorized.');
    const recordedInbox = { hasProcessed: async () => false, recordProcessed: async () => 'recorded' as const };
    await expect(deliverIntegrationEvent(delivery, 'tenant-a', recordedInbox, 'invalid')).rejects.toThrow('Processed timestamp is invalid.');
  });
});
