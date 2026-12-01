import { describe, expect, it } from 'vitest';
import { publishTenantEvent } from '../../../src/contexts/event-bus/application/publish-tenant-event';
import { EventRegistry } from '../../../src/contexts/event-bus/application/event-registry';
import { defineEventContract } from '../../../src/contexts/event-bus/domain/event-contract';
import { EventPublicationUnitOfWork } from '../../../src/contexts/event-bus/application/publish-tenant-event';

const principal = { principalId: 'user-a', tenantId: 'tenant-a', roles: ['tenant_admin'] };
const body = {
  event_id: '123e4567-e89b-12d3-a456-426614174000', aggregate_id: 'aggregate-a', tenant_id: 'tenant-a',
  timestamp: '2026-11-30T00:00:00Z', event_type: 'tenant.UserCreated', schema_version: '1.0.0',
  source_module: 'tenant-module', data: { name: 'Tenant' }, metadata: { correlation_id: 'corr-a' },
};
function registry(sourceModuleId = 'tenant-module') {
  const value = new EventRegistry();
  value.register(defineEventContract('tenant.UserCreated', '1.0.0', sourceModuleId), 'Tenant event');
  return value;
}

describe('publish tenant event application', () => {
  it('accepts authorized valid envelopes and sends a stable fingerprint to the unit of work', async () => {
    let accepted: Parameters<EventPublicationUnitOfWork['accept']>[0] | undefined;
    const unitOfWork: EventPublicationUnitOfWork = { accept: async (input) => { accepted = input; return { eventId: input.eventId, status: 'accepted', acceptedAt: '2026-11-30T00:01:00Z' }; } };
    const deps = { registry: registry(), unitOfWork, fingerprintKey: 'test-key' };
    await expect(publishTenantEvent({ principal, tenantId: 'tenant-a', idempotencyKey: 'key-a', body }, deps))
      .resolves.toMatchObject({ eventId: body.event_id, status: 'accepted' });
    expect(accepted).toMatchObject({ principalId: 'user-a', tenantId: 'tenant-a', idempotencyKey: 'key-a', publisherModuleId: 'tenant-module' });
    expect(accepted?.fingerprint).toMatch(/^[0-9a-f]{64}$/);
  });

  it('rejects tenant authority, idempotency, envelope, and registered contract mismatches', async () => {
    const deps = { registry: registry(), unitOfWork: { accept: async () => 'idempotency_conflict' as const }, fingerprintKey: 'key' };
    await expect(publishTenantEvent({ principal: { ...principal, roles: ['user'] }, tenantId: 'tenant-a', idempotencyKey: 'key', body }, deps)).rejects.toThrow('Tenant publication authority is required.');
    await expect(publishTenantEvent({ principal, tenantId: 'other', idempotencyKey: 'key', body }, deps)).rejects.toThrow('Tenant publication authority is required.');
    await expect(publishTenantEvent({ principal, tenantId: 'tenant-a', idempotencyKey: ' ', body }, deps)).rejects.toThrow('Idempotency key is required.');
    await expect(publishTenantEvent({ principal, tenantId: 'tenant-a', idempotencyKey: 'key', body: { ...body, unexpected: true } }, deps)).rejects.toMatchObject({ code: 'EVENT_SCHEMA_INVALID' });
    await expect(publishTenantEvent({ principal, tenantId: 'tenant-a', idempotencyKey: 'key', body: { ...body, tenant_id: 'other' } }, deps)).rejects.toMatchObject({ code: 'TENANT_CONTEXT_MISMATCH' });
    await expect(publishTenantEvent({ principal, tenantId: 'tenant-a', idempotencyKey: 'key', body }, { ...deps, registry: registry('different-module') })).rejects.toMatchObject({ code: 'EVENT_SCHEMA_INVALID' });
  });

  it('maps idempotency and event conflicts to business errors', async () => {
    const run = (result: 'idempotency_conflict' | 'event_conflict') => publishTenantEvent(
      { principal, tenantId: 'tenant-a', idempotencyKey: 'key-a', body },
      { registry: registry(), unitOfWork: { accept: async () => result }, fingerprintKey: 'test-key' },
    );
    await expect(run('idempotency_conflict')).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
    await expect(run('event_conflict')).rejects.toMatchObject({ code: 'EVENT_CONFLICT' });
  });
});
