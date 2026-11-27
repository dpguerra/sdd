import { describe, expect, it } from 'vitest';
import {
  createSdkContext,
  createIntegrationEventEnvelope,
  consumeIntegrationEventOnce,
} from '../../../packages/extension-sdk/src/index';

describe('extension SDK Event Bus interoperability', () => {
  it('preserves tenant, correlation and trace metadata and consumes duplicate events once', () => {
    const context = createSdkContext({
      tenantId: 'tenant-a',
      correlationId: 'correlation-a',
      traceId: 'trace-a',
    });
    const event = createIntegrationEventEnvelope(
      context,
      {
        eventType: 'orders.OrderCreated',
        schemaVersion: '1.0.0',
        sourceModuleId: 'orders',
      },
      { orderId: 'order-computed-a' },
    );
    expect(event.tenantId).toBe('tenant-a');
    expect(event.correlationId).toBe('correlation-a');
    expect(event.metadata.traceId).toBe('trace-a');

    let operations = 0;
    const first = consumeIntegrationEventOnce(event, 'delivery-a', () => ++operations);
    const duplicate = consumeIntegrationEventOnce(event, 'delivery-a', () => ++operations);
    expect(first.applied).toBe(true);
    expect(duplicate.applied).toBe(false);
    expect(operations).toBe(1);
  });

  it('rejects cross-context and unsupported event metadata', () => {
    expect(() =>
      createSdkContext({
        tenantId: 'tenant-b',
        correlationId: '',
        traceId: 'trace-b',
      }),
    ).toThrow();
    expect(() =>
      createIntegrationEventEnvelope(
        { tenantId: 'tenant-a', correlationId: 'correlation-a', traceId: 'trace-a' },
        {
          eventType: 'Invalid',
          schemaVersion: 'latest',
          sourceModuleId: '',
        },
        {},
      ),
    ).toThrow();
  });
});
