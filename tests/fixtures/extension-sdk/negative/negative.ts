import {
  createSdkContext,
  createIntegrationEventEnvelope,
} from '../../../../packages/extension-sdk/src/index';

createSdkContext({
  tenantId: '',
  correlationId: '',
});

createIntegrationEventEnvelope(
  {
    tenantId: 'tenant-a',
    correlationId: 'correlation-a',
    traceId: 'trace-a',
  },
  {
    eventType: 'Invalid',
    schemaVersion: 'not-a-version',
    sourceModuleId: '',
  },
  { requiredField: 7 },
);
