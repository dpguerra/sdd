import { describe, expect, it } from 'vitest';
import { createDomainEvent, DomainEventInput, EventDomainError } from '../../../src/contexts/event-bus/domain/domain-event';

const input: DomainEventInput = {
  eventId: 'event-a', aggregateId: 'aggregate-a', tenantId: 'tenant-a',
  timestamp: '2026-11-30T00:00:00Z', eventType: 'tenant.UserCreated', data: { userId: 'user-a' },
  metadata: { source: 'unit' }, schemaVersion: '1.0.0', sourceModuleId: 'module-a', correlationId: 'corr-a',
};

describe('domain event factory', () => {
  it('rejects non-object payload and metadata', () => {
    expect(() => createDomainEvent({ ...input, eventId: ' ' }))
      .toThrow('Domain event metadata is incomplete.');
    expect(() => createDomainEvent({ ...input, eventType: 'invalid' }))
      .toThrow('Event type or schema version is unsupported.');
    expect(() => createDomainEvent({ ...input, schemaVersion: 'v1' }))
      .toThrow('Event type or schema version is unsupported.');
    expect(() => createDomainEvent({ ...input, data: null as unknown as Readonly<Record<string, unknown>> }))
      .toThrow('Domain event payload must be plain metadata and data.');
    expect(() => createDomainEvent({ ...input, metadata: null as unknown as Readonly<Record<string, unknown>> }))
      .toThrow('Domain event payload must be plain metadata and data.');
    expect(new EventDomainError('bad').code).toBe('EVENT_DOMAIN_VIOLATION');
  });

  it('normalizes timestamp and freezes payload with correlation metadata', () => {
    const event = createDomainEvent(input);
    expect(event.timestamp).toBe('2026-11-30T00:00:00.000Z');
    expect(event.metadata.correlation_id).toBe('corr-a');
    expect(Object.isFrozen(event.data)).toBe(true);
    expect(Object.isFrozen(event.metadata)).toBe(true);
  });
});
