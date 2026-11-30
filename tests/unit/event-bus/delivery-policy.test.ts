import { describe, expect, it } from 'vitest';
import {
  nextExponentialBackoff,
  parseEventDeliveryPolicy,
} from '../../../src/contexts/event-bus/application/delivery-policy';

describe('configurable Event Bus delivery policy', () => {
  it('fails closed for missing, malformed and invalid policy', () => {
    expect(() => parseEventDeliveryPolicy(undefined)).toThrow();
    expect(() => parseEventDeliveryPolicy('{')).toThrow();
    expect(() =>
      parseEventDeliveryPolicy(
        JSON.stringify({
          maxAttempts: 0,
          initialBackoffMs: 10,
          maxBackoffMs: 100,
          reconciliationWindowMs: 300,
          deadLetterRetentionMs: 300,
          leaseDurationMs: 60000,
          confirmationTimeoutMs: 5000,
          leaseMarginMs: 5000,
          subscriberDeadLetterDestinations: {},
        }),
      ),
    ).toThrow();
  });

  it('bounds retries with exponential capped backoff and dead-letter retention', () => {
    const policy = parseEventDeliveryPolicy(
      JSON.stringify({
        maxAttempts: 4,
        initialBackoffMs: 10,
        maxBackoffMs: 100,
        reconciliationWindowMs: 300,
        deadLetterRetentionMs: 300,
        leaseDurationMs: 60000,
        confirmationTimeoutMs: 5000,
        leaseMarginMs: 5000,
        subscriberDeadLetterDestinations: {
          'module-b': 'events.module-b.dead-letter',
        },
      }),
    );
    expect(nextExponentialBackoff(policy, 1)).toBe(10);
    expect(nextExponentialBackoff(policy, 2)).toBe(20);
    expect(nextExponentialBackoff(policy, 3)).toBe(40);
  });

  it('requires valid confirmation settings and a lease longer than timeout plus margin', () => {
    const base = {
      maxAttempts: 3,
      initialBackoffMs: 10,
      maxBackoffMs: 100,
      reconciliationWindowMs: 300000,
      deadLetterRetentionMs: 300000,
      leaseDurationMs: 60000,
      confirmationTimeoutMs: 5000,
      leaseMarginMs: 5000,
      subscriberDeadLetterDestinations: { 'module-a': 'dlq-a' },
    };
    expect(parseEventDeliveryPolicy(JSON.stringify(base))).toMatchObject({
      confirmationTimeoutMs: 5000,
      leaseMarginMs: 5000,
    });
    expect(() => parseEventDeliveryPolicy(JSON.stringify({ ...base, leaseDurationMs: 9999 }))).toThrow();
    expect(() => parseEventDeliveryPolicy(JSON.stringify({ ...base, leaseDurationMs: 10000 }))).toThrow();

    for (const field of ['confirmationTimeoutMs', 'leaseMarginMs'] as const) {
      for (const invalid of [undefined, 0, -1, Number.NaN, 1.5]) {
        const candidate: Record<string, unknown> = { ...base, [field]: invalid };
        if (invalid === undefined) delete candidate[field];
        expect(() => parseEventDeliveryPolicy(JSON.stringify(candidate))).toThrow();
      }
    }
  });

  it('rejects unsafe integer settings and accepts a safe maximum lease when the limits fit', () => {
    const base = {
      maxAttempts: 3,
      initialBackoffMs: 10,
      maxBackoffMs: 100,
      reconciliationWindowMs: 300000,
      deadLetterRetentionMs: 300000,
      leaseDurationMs: 60000,
      confirmationTimeoutMs: 5000,
      leaseMarginMs: 5000,
      subscriberDeadLetterDestinations: { 'module-a': 'dlq-a' },
    };
    expect(() => parseEventDeliveryPolicy(JSON.stringify({ ...base, leaseDurationMs: 2 ** 53 }))).toThrow();
    expect(() => parseEventDeliveryPolicy(JSON.stringify({ ...base, leaseDurationMs: Number.MAX_VALUE, confirmationTimeoutMs: 2 ** 53 }))).toThrow();
    expect(() => parseEventDeliveryPolicy(JSON.stringify({ ...base, leaseDurationMs: Number.MAX_VALUE, leaseMarginMs: 2 ** 53 }))).toThrow();

    expect(parseEventDeliveryPolicy(JSON.stringify({
      ...base,
      leaseDurationMs: Number.MAX_SAFE_INTEGER,
      confirmationTimeoutMs: 1,
      leaseMarginMs: 1,
    })).leaseDurationMs).toBe(Number.MAX_SAFE_INTEGER);
    expect(() => parseEventDeliveryPolicy(JSON.stringify({
      ...base,
      leaseDurationMs: Number.MAX_VALUE,
      confirmationTimeoutMs: Number.MAX_SAFE_INTEGER,
      leaseMarginMs: 1,
    }))).toThrow();
  });
});
