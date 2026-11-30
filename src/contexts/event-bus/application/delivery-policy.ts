import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

export interface EventDeliveryPolicy {
  readonly maxAttempts: number;
  readonly initialBackoffMs: number;
  readonly maxBackoffMs: number;
  readonly reconciliationWindowMs: number;
  readonly deadLetterRetentionMs: number;
  readonly subscriberDeadLetterDestinations: Readonly<Record<string, string>>;
  readonly leaseDurationMs: number;
  readonly confirmationTimeoutMs: number;
  readonly leaseMarginMs: number;
}

export function parseEventDeliveryPolicy(
  raw: string | undefined,
): EventDeliveryPolicy {
  if (!raw?.trim()) {
    throw new ValidationError('EVENT_DELIVERY_POLICY is required.');
  }
  let value: unknown;
  try {
    value = JSON.parse(raw) as unknown;
  } catch {
    throw new ValidationError('EVENT_DELIVERY_POLICY must be valid JSON.');
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ValidationError('EVENT_DELIVERY_POLICY must be a JSON object.');
  }
  const policy = value as Record<string, unknown>;
  const maxAttempts = policy.maxAttempts;
  const initialBackoffMs = policy.initialBackoffMs;
  const maxBackoffMs = policy.maxBackoffMs;
  const reconciliationWindowMs = policy.reconciliationWindowMs;
  const deadLetterRetentionMs = policy.deadLetterRetentionMs;
  const destinations = policy.subscriberDeadLetterDestinations;
  const leaseDurationMs = policy.leaseDurationMs;
  const confirmationTimeoutMs = policy.confirmationTimeoutMs;
  const leaseMarginMs = policy.leaseMarginMs;
  if (
    typeof maxAttempts !== 'number' ||
    !Number.isInteger(maxAttempts) ||
    maxAttempts < 1 ||
    typeof initialBackoffMs !== 'number' ||
    !Number.isFinite(initialBackoffMs) ||
    initialBackoffMs < 0 ||
    typeof maxBackoffMs !== 'number' ||
    !Number.isFinite(maxBackoffMs) ||
    maxBackoffMs < initialBackoffMs ||
    typeof reconciliationWindowMs !== 'number' ||
    !Number.isFinite(reconciliationWindowMs) ||
    reconciliationWindowMs < 0 ||
    typeof deadLetterRetentionMs !== 'number' ||
    !Number.isFinite(deadLetterRetentionMs) ||
    deadLetterRetentionMs < reconciliationWindowMs ||
    typeof leaseDurationMs !== 'number' ||
    !Number.isSafeInteger(leaseDurationMs) ||
    leaseDurationMs <= 0 ||
    typeof confirmationTimeoutMs !== 'number' ||
    !Number.isSafeInteger(confirmationTimeoutMs) ||
    confirmationTimeoutMs <= 0 ||
    typeof leaseMarginMs !== 'number' ||
    !Number.isSafeInteger(leaseMarginMs) ||
    leaseMarginMs <= 0 ||
    !Number.isSafeInteger(confirmationTimeoutMs + leaseMarginMs) ||
    leaseDurationMs <= confirmationTimeoutMs + leaseMarginMs ||
    typeof destinations !== 'object' ||
    destinations === null ||
    Array.isArray(destinations)
  ) {
    throw new ValidationError('EVENT_DELIVERY_POLICY contains invalid values.');
  }
  const entries = Object.entries(destinations);
  if (
    entries.length === 0 ||
    entries.some(
      ([subscriber, destination]) =>
        !subscriber.trim() ||
        typeof destination !== 'string' ||
        !destination.trim(),
    )
  ) {
    throw new ValidationError(
      'Every subscriber needs a dead-letter destination.',
    );
  }
  return Object.freeze({
    maxAttempts,
    initialBackoffMs,
    maxBackoffMs,
    reconciliationWindowMs,
    deadLetterRetentionMs,
    subscriberDeadLetterDestinations: Object.freeze({
      ...destinations,
    }),
    leaseDurationMs,
    confirmationTimeoutMs,
    leaseMarginMs,
  });
}

export function nextExponentialBackoff(
  policy: EventDeliveryPolicy,
  attempt: number,
): number {
  if (!Number.isInteger(attempt) || attempt < 1) {
    throw new ValidationError('Retry attempt must be a positive integer.');
  }
  if (attempt >= policy.maxAttempts) return policy.maxBackoffMs;
  return Math.min(
    policy.initialBackoffMs * 2 ** Math.max(0, attempt - 1),
    policy.maxBackoffMs,
  );
}
