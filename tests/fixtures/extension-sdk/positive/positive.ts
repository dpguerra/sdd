import {
  createSdkContext,
  createIntegrationEventEnvelope,
  consumeIntegrationEventOnce,
} from '../../../../packages/extension-sdk/src/index';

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
  { orderId: 'order-a' },
);

consumeIntegrationEventOnce(event, 'delivery-a', () => 'applied');
