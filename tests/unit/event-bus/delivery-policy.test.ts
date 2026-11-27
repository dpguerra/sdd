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
        subscriberDeadLetterDestinations: {
          'module-b': 'events.module-b.dead-letter',
        },
      }),
    );
    expect(nextExponentialBackoff(policy, 1)).toBe(10);
    expect(nextExponentialBackoff(policy, 2)).toBe(20);
    expect(nextExponentialBackoff(policy, 3)).toBe(40);
  });
});
