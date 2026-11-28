import { describe, expect, it } from 'vitest';
import { emitOperationTelemetry } from '../../../src/shared/observability/open-telemetry';

describe('module telemetry', () => {
  it('emits success and failure telemetry with computed operation and trace facts', () => {
    const success = emitOperationTelemetry({
      operationId: 'getTenantSettings',
      capabilityId: 'tenant.getSettings',
      tenantId: 'tenant-a',
      correlationId: 'correlation-a',
      traceId: 'trace-a',
      outcome: 'success',
      durationMs: 17,
      normalizedFailure: null,
    });
    const failure = emitOperationTelemetry({
      operationId: 'getTenantSettings',
      capabilityId: 'tenant.getSettings',
      tenantId: 'tenant-a',
      correlationId: 'correlation-a',
      traceId: 'trace-a',
      outcome: 'failure',
      durationMs: 31,
      normalizedFailure: 'VALIDATION_FAILED',
      sensitiveMarker: 'PLAINTEXT-SECRET-7f3a',
    });
    expect(success.outcome).toBe('success');
    expect(success.durationMs).toBe(17);
    expect(failure.outcome).toBe('failure');
    expect(failure.normalizedFailure).toBe('VALIDATION_FAILED');
    expect(JSON.stringify(failure)).not.toContain('PLAINTEXT-SECRET-7f3a');
  });

  it('rejects incomplete telemetry instead of inventing trace or tenant facts', () => {
    expect(() =>
      emitOperationTelemetry({
        operationId: '',
        capabilityId: '',
        tenantId: null,
        correlationId: '',
        traceId: null,
        outcome: 'success',
        durationMs: -1,
        normalizedFailure: null,
      }),
    ).toThrow();
  });

  it('FR-144 exposes tenant-safe Notification delivery telemetry and redacts secrets', () => {
    const delivery = emitOperationTelemetry({
      operationId: 'queryNotificationDelivery',
      capabilityId: 'notification.deliveryStatus',
      tenantId: 'tenant-a',
      correlationId: 'notification-correlation-a',
      traceId: 'notification-trace-a',
      outcome: 'success',
      durationMs: 23,
      normalizedFailure: null,
      sensitiveMarker: 'PLAINTEXT-SECRET-7f3a',
    });
    expect(delivery).toMatchObject({
      tenantId: 'tenant-a',
      correlationId: 'notification-correlation-a',
      traceId: 'notification-trace-a',
      outcome: 'success',
    });
    expect(JSON.stringify(delivery)).not.toContain('PLAINTEXT-SECRET-7f3a');

    expect(() =>
      emitOperationTelemetry({
        operationId: '',
        capabilityId: 'notification.deliveryStatus',
        tenantId: 'tenant-b',
        correlationId: '',
        traceId: null,
        outcome: 'failure',
        durationMs: -1,
        normalizedFailure: 'VALIDATION_FAILED',
      }),
    ).toThrow();
  });
});
