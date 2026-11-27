import {
  trace,
  SpanStatusCode,
  metrics,
  type Context,
} from '@opentelemetry/api';
import { redactSecrets } from '../application/validation/request-validation';
import { ValidationError } from '../application/errors/error-hierarchy';

export interface OperationTelemetryInput {
  readonly operationId: string;
  readonly capabilityId: string;
  readonly tenantId: string | null;
  readonly correlationId: string;
  readonly traceId: string | null;
  readonly outcome: 'success' | 'failure';
  readonly durationMs: number;
  readonly normalizedFailure: string | null;
  readonly sensitiveMarker?: string;
}

export interface OperationTelemetryRecord {
  readonly operationId: string;
  readonly capabilityId: string;
  readonly tenantId: string | null;
  readonly correlationId: string;
  readonly traceId: string | null;
  readonly outcome: 'success' | 'failure';
  readonly durationMs: number;
  readonly normalizedFailure: string | null;
  readonly redacted: boolean;
}

export interface EventCorrelationEvidence {
  readonly originatingOperationId: string;
  readonly domainOccurrenceId: string;
  readonly eventId: string;
  readonly publicationId: string;
  readonly deliveryAttemptId: string;
  readonly subscriberOutcome: 'success' | 'failure';
  readonly tenantId: string;
  readonly correlationId: string;
  readonly traceId: string;
}

export function emitEventCorrelationEvidence(
  evidence: EventCorrelationEvidence,
): EventCorrelationEvidence {
  if (
    !evidence.originatingOperationId.trim() ||
    !evidence.domainOccurrenceId.trim() ||
    !evidence.eventId.trim() ||
    !evidence.publicationId.trim() ||
    !evidence.deliveryAttemptId.trim() ||
    !evidence.tenantId.trim() ||
    !evidence.correlationId.trim() ||
    !evidence.traceId.trim()
  ) {
    throw new ValidationError('Event correlation evidence is incomplete.');
  }
  if (evidence.tenantId !== evidence.tenantId.trim()) {
    throw new ValidationError('Event correlation tenant is invalid.');
  }
  return Object.freeze({ ...evidence });
}

export function emitOperationTelemetry(
  input: OperationTelemetryInput,
  context?: Context,
): OperationTelemetryRecord {
  if (
    !input.operationId.trim() ||
    !input.capabilityId.trim() ||
    !input.correlationId.trim() ||
    !Number.isFinite(input.durationMs) ||
    input.durationMs < 0
  ) {
    throw new ValidationError('Operation telemetry metadata is incomplete.');
  }
  const tracer = trace.getTracer('foundation-provider-neutral');
  const meter = metrics.getMeter('foundation-provider-neutral');
  const duration = meter.createHistogram('foundation.operation.duration_ms');
  const outcomes = meter.createCounter('foundation.operation.outcomes');
  const span = tracer.startSpan(input.operationId, undefined, context);
  span.setAttributes({
    'foundation.operation_id': input.operationId,
    'foundation.capability_id': input.capabilityId,
    'foundation.tenant_id': input.tenantId ?? 'platform',
    'foundation.correlation_id': input.correlationId,
    'foundation.outcome': input.outcome,
    'foundation.duration_ms': input.durationMs,
  });
  if (input.normalizedFailure !== null) {
    span.setAttribute(
      'foundation.normalized_failure',
      redactSecrets(input.normalizedFailure) as string,
    );
  }
  const redactedSensitiveMarker =
    typeof input.sensitiveMarker === 'string'
      ? redactSecrets(input.sensitiveMarker)
      : null;
  if (redactedSensitiveMarker !== null && typeof redactedSensitiveMarker !== 'string') {
    throw new Error('Sensitive telemetry could not be redacted.');
  }
  span.setStatus({
    code:
      input.outcome === 'success'
        ? SpanStatusCode.OK
        : SpanStatusCode.ERROR,
  });
  duration.record(input.durationMs, {
    'foundation.operation_id': input.operationId,
    'foundation.outcome': input.outcome,
  });
  outcomes.add(1, {
    'foundation.operation_id': input.operationId,
    'foundation.outcome': input.outcome,
  });
  const actualTraceId = span.spanContext().traceId;
  span.end();
  return Object.freeze({
    operationId: input.operationId,
    capabilityId: input.capabilityId,
    tenantId: input.tenantId,
    correlationId: input.correlationId,
    traceId: input.traceId ?? actualTraceId,
    outcome: input.outcome,
    durationMs: input.durationMs,
    normalizedFailure:
      input.normalizedFailure === null
        ? null
        : (redactSecrets(input.normalizedFailure) as string),
    redacted: true,
  });
}
