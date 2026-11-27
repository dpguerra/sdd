import { describe, expect, it } from 'vitest';
import { resolveCorrelationId, extractTraceContext, injectTraceContext } from '../../../src/shared/observability/telemetry';
import {
  emitEventCorrelationEvidence,
  emitOperationTelemetry,
} from '../../../src/shared/observability/open-telemetry';

describe('distributed tracing propagation', () => {
  it('links correlation and trace context across application stages', () => {
    const correlationId = resolveCorrelationId('correlation-a');
    const carrier: Record<string, string> = {};
    injectTraceContext(extractTraceContext({}), carrier);
    carrier['x-correlation-id'] = correlationId;
    const record = emitOperationTelemetry({
      operationId: 'application-operation',
      capabilityId: 'foundation.application',
      tenantId: 'tenant-a',
      correlationId,
      traceId: carrier['traceparent'] ?? null,
      outcome: 'success',
      durationMs: 9,
      normalizedFailure: null,
    });
    expect(record.correlationId).toBe(correlationId);
    expect(record.traceId).toBeTruthy();
  });

  it('rejects invalid correlation identifiers', () => {
    expect(() => resolveCorrelationId('bad value')).toThrow();
  });

  it('links US4-15 event occurrence, publication, delivery and subscriber outcome', () => {
    const evidence = emitEventCorrelationEvidence({
      originatingOperationId: 'operation-a',
      domainOccurrenceId: 'domain-occurrence-a',
      eventId: 'event-a',
      publicationId: 'publication-a',
      deliveryAttemptId: 'delivery-attempt-a',
      subscriberOutcome: 'success',
      tenantId: 'tenant-a',
      correlationId: 'correlation-a',
      traceId: 'trace-a',
    });
    expect(evidence.eventId).toBe('event-a');
    expect(evidence.deliveryAttemptId).toBe('delivery-attempt-a');
    expect(evidence.subscriberOutcome).toBe('success');
  });

  it('rejects incomplete US4-15 event correlation evidence', () => {
    expect(() =>
      emitEventCorrelationEvidence({
        originatingOperationId: '',
        domainOccurrenceId: '',
        eventId: '',
        publicationId: '',
        deliveryAttemptId: '',
        subscriberOutcome: 'success',
        tenantId: 'tenant-a',
        correlationId: '',
        traceId: '',
      }),
    ).toThrow();
  });
});
