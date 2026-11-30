import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChannelModel, ConfirmChannel } from 'amqplib';
import { InfrastructureError } from '../../../src/shared/application/errors/error-hierarchy';
import { EventDeliveryPolicy, parseEventDeliveryPolicy } from '../../../src/contexts/event-bus/application/delivery-policy';
import { RabbitMqEventBusAdapter } from '../../../src/contexts/event-bus/infrastructure/adapters/rabbitmq-event-bus-adapter';

const mocks = vi.hoisted(() => ({ connect: vi.fn() }));
vi.mock('amqplib', () => ({ default: { connect: mocks.connect } }));

function policy(): EventDeliveryPolicy {
  return parseEventDeliveryPolicy(JSON.stringify({
    maxAttempts: 2,
    initialBackoffMs: 1,
    maxBackoffMs: 2,
    reconciliationWindowMs: 300000,
    deadLetterRetentionMs: 300000,
    leaseDurationMs: 60000,
    confirmationTimeoutMs: 20,
    leaseMarginMs: 5,
    subscriberDeadLetterDestinations: { 'module-a': 'dlq-a' },
  }));
}

function setup(waitForConfirms: () => Promise<void>) {
  const channel = {
    on: vi.fn(),
    assertExchange: vi.fn().mockResolvedValue(undefined),
    assertQueue: vi.fn().mockResolvedValue(undefined),
    bindQueue: vi.fn().mockResolvedValue(undefined),
    publish: vi.fn().mockReturnValue(true),
    waitForConfirms: vi.fn(waitForConfirms),
    close: vi.fn().mockResolvedValue(undefined),
    checkQueue: vi.fn().mockResolvedValue({}),
  } as unknown as ConfirmChannel;
  const connection = {
    on: vi.fn(),
    once: vi.fn(),
    createConfirmChannel: vi.fn().mockResolvedValue(channel),
    close: vi.fn().mockResolvedValue(undefined),
  } as unknown as ChannelModel;
  mocks.connect.mockResolvedValue(connection);
  const adapter = new RabbitMqEventBusAdapter('amqp://fake', {
    exchange: 'events', deadLetterExchange: 'events.dlq', subscribers: [],
  }, policy());
  const event = { eventType: 'platform.TenantCreated', eventId: 'event-1', tenantId: 'tenant-1', correlationId: 'corr-1' };
  return { adapter, channel, event };
}

describe('RabbitMQ publisher confirmation timeout', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it('rejects after the configured limit and leaves no timeout timer', async () => {
    const { adapter, channel, event } = setup(() => new Promise<void>(() => {}));
    await adapter.connect();
    const result = adapter.publish(event).then(
      () => ({ kind: 'resolved' as const }),
      (error: unknown) => ({ kind: 'rejected' as const, error }),
    );
    const guard = new Promise<{ kind: 'pending' }>((resolve) => setTimeout(() => resolve({ kind: 'pending' }), 50));
    await vi.advanceTimersByTimeAsync(20);
    const pendingTimers = vi.getTimerCount();
    vi.clearAllTimers();
    const outcome = await Promise.race([result, guard]);
    expect(outcome.kind).toBe('rejected');
    if (outcome.kind === 'rejected') {
      expect(outcome.error).toBeInstanceOf(InfrastructureError);
      expect((outcome.error as InfrastructureError).code).toBe('RABBITMQ_CONFIRMATION_TIMEOUT');
    }
    expect(channel.waitForConfirms).toHaveBeenCalledOnce();
    expect(pendingTimers).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
    await adapter.close();
  });

  it('accepts an early confirmation and clears its timer', async () => {
    const { adapter, channel, event } = setup(async () => undefined);
    const timeout = vi.spyOn(globalThis, 'setTimeout');
    await adapter.connect();
    await expect(adapter.publish(event)).resolves.toMatchObject({ outcome: 'accepted' });
    expect(timeout).toHaveBeenCalledWith(expect.any(Function), 20);
    expect(vi.getTimerCount()).toBe(0);
    expect(channel.waitForConfirms).toHaveBeenCalledOnce();
    await adapter.close();
  });

  it('remains usable after a confirmation timeout under the existing error handling', async () => {
    let calls = 0;
    const { adapter, channel, event } = setup(() => {
      calls += 1;
      return calls === 1 ? new Promise<void>(() => {}) : Promise.resolve();
    });
    await adapter.connect();
    const first = adapter.publish(event).then(
      () => ({ kind: 'resolved' as const }),
      (error: unknown) => ({ kind: 'rejected' as const, error }),
    );
    const guard = new Promise<{ kind: 'pending' }>((resolve) => setTimeout(() => resolve({ kind: 'pending' }), 50));
    await vi.advanceTimersByTimeAsync(20);
    vi.clearAllTimers();
    const outcome = await Promise.race([first, guard]);
    expect(outcome.kind).toBe('rejected');
    await expect(adapter.publish(event)).resolves.toMatchObject({ outcome: 'accepted' });
    expect(adapter.isConnected()).toBe(true);
    expect(channel.waitForConfirms).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
    await adapter.close();
  });
});
