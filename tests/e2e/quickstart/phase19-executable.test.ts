import { describe, expect, it } from 'vitest';
import { getCodeGeneratedDocumentationSections, searchDocumentation } from '../../../src/channels/portal/documentation-search.adapter';
import { createSdkContext, createIntegrationEventEnvelope } from '../../../packages/extension-sdk/src/index';
import { emitEventCorrelationEvidence } from '../../../src/shared/observability/open-telemetry';

describe('T141 executable quickstart scenarios', () => {
  it('covers US8-6 standards history consultation', () => {
    const sections = getCodeGeneratedDocumentationSections('2.0.0');
    expect(sections.find((entry) => entry.id === 'standards-history')?.title).toContain('2.0.0');
    expect(searchDocumentation('standards history').entries.length).toBeGreaterThan(0);
  });

  it('covers SDK-3 multiple standalone extension startup contracts', () => {
    const extensions = ['orders', 'analytics'].map((moduleId) => {
      const context = createSdkContext({
        tenantId: 'tenant-a',
        correlationId: `correlation-${moduleId}`,
        traceId: `trace-${moduleId}`,
      });
      return createIntegrationEventEnvelope(
        context,
        {
          eventType: `${moduleId}.Changed`,
          schemaVersion: '1.0.0',
          sourceModuleId: moduleId,
        },
        {},
      );
    });
    expect(extensions).toHaveLength(2);
    expect(extensions.map((event) => event.sourceModuleId)).toEqual(['orders', 'analytics']);
  });

  it('covers US10-5 trace propagation and rejects incomplete cross-boundary evidence', () => {
    const evidence = emitEventCorrelationEvidence({
      originatingOperationId: 'operation-a',
      domainOccurrenceId: 'domain-a',
      eventId: 'event-a',
      publicationId: 'publication-a',
      deliveryAttemptId: 'delivery-a',
      subscriberOutcome: 'success',
      tenantId: 'tenant-a',
      correlationId: 'correlation-a',
      traceId: 'trace-a',
    });
    expect(evidence.traceId).toBe('trace-a');
    expect(() => emitEventCorrelationEvidence({
      ...evidence,
      tenantId: '',
    })).toThrow();
  });
});
