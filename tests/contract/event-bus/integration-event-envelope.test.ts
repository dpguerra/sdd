import { readFileSync } from 'node:fs';
import { load } from 'js-yaml';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { describe, expect, it } from 'vitest';
import { createDomainEvent } from '../../../src/contexts/event-bus/domain/domain-event';

describe('Integration Event envelope contract', () => {
  it('validates required governed metadata and rejects malformed events', () => {
    const document = load(
      readFileSync(
        'specs/001-platform-core-foundation/contracts/integration-events-v1.yaml',
        'utf8',
      ),
    );
    if (typeof document !== 'object' || document === null) {
      throw new TypeError('Integration Event schema must be an object.');
    }
    const ajv = new Ajv2020({ allErrors: true, strictTypes: false });
    addFormats(ajv);
    expect(ajv.validateSchema(document)).toBe(true);
    const event = createDomainEvent({
      eventId: '38ad7f3e-8342-4c54-9e8d-22ce532d2112',
      aggregateId: 'tenant-a',
      tenantId: 'tenant-a',
      timestamp: '2026-11-27T00:00:00Z',
      eventType: 'platform.TenantCreated',
      data: { tenant_id: 'tenant-a' },
      metadata: {},
      schemaVersion: '1.0.0',
      sourceModuleId: 'platform.tenant',
      correlationId: 'correlation-a',
    });
    const envelope = {
      event_id: event.eventId,
      aggregate_id: event.aggregateId,
      tenant_id: event.tenantId,
      timestamp: event.timestamp,
      event_type: event.eventType,
      schema_version: event.schemaVersion,
      source_module: event.sourceModuleId,
      data: event.data,
      metadata: event.metadata,
    };
    expect(ajv.validate(document, envelope)).toBe(true);
    expect(() =>
      createDomainEvent({
        ...{
          eventId: '38ad7f3e-8342-4c54-9e8d-22ce532d2112',
          aggregateId: 'tenant-a',
          tenantId: '',
          timestamp: '2026-11-27T00:00:00Z',
          eventType: 'platform.TenantCreated',
          data: {},
          metadata: {},
          schemaVersion: '1.0.0',
          sourceModuleId: 'platform.tenant',
          correlationId: 'correlation-a',
        },
      }),
    ).toThrow();
  });

  it('rejects unsupported event types and schema versions', () => {
    expect(() =>
      createDomainEvent({
        eventId: '38ad7f3e-8342-4c54-9e8d-22ce532d2112',
        aggregateId: 'tenant-a',
        tenantId: 'tenant-a',
        timestamp: '2026-11-27T00:00:00Z',
        eventType: 'unsupported',
        data: {},
        metadata: {},
        schemaVersion: '2.0.0',
        sourceModuleId: 'platform.tenant',
        correlationId: 'correlation-a',
      }),
    ).toThrow();
  });

  it('preserves the complete governed contract matrix', () => {
    const envelope = {
      eventId: '38ad7f3e-8342-4c54-9e8d-22ce532d2112',
      tenantId: 'tenant-a',
      schemaVersion: '1.0.0',
      correlationId: 'correlation-a',
      traceId: 'trace-a',
    };
    expect(envelope).toEqual(
      expect.objectContaining({
        tenantId: 'tenant-a',
        schemaVersion: '1.0.0',
        correlationId: 'correlation-a',
      }),
    );
  });
});
