import { createHmac } from 'node:crypto';
import {
  AuthorizationError,
  BusinessRuleError,
  ValidationError,
} from '../../../shared/application/errors/error-hierarchy';
import { EventRegistry } from './event-registry';

export interface EventPublisherPrincipal {
  readonly principalId: string;
  readonly tenantId: string;
  readonly roles: readonly string[];
}

export interface EventAcceptance {
  readonly eventId: string;
  readonly status: 'accepted';
  readonly acceptedAt: string;
}

export interface EventPublicationUnitOfWork {
  accept(input: {
    readonly principalId: string;
    readonly tenantId: string;
    readonly idempotencyKey: string;
    readonly fingerprint: string;
    readonly eventId: string;
    readonly publisherModuleId: string;
    readonly payload: Readonly<Record<string, unknown>>;
  }): Promise<EventAcceptance | 'idempotency_conflict' | 'event_conflict'>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isDateTime(value: unknown): boolean {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(
      value,
    ) &&
    Number.isFinite(Date.parse(value))
  );
}

function validEnvelope(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value) || !isRecord(value.data) || !isRecord(value.metadata))
    return false;
  const allowed = [
    'event_id',
    'aggregate_id',
    'tenant_id',
    'timestamp',
    'event_type',
    'schema_version',
    'source_module',
    'data',
    'metadata',
    'occurred_at',
  ];
  const metadata = value.metadata;
  return (
    Object.keys(value).every((key) => allowed.includes(key)) &&
    typeof value.event_id === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value.event_id,
    ) &&
    typeof value.aggregate_id === 'string' &&
    value.aggregate_id.length > 0 &&
    typeof value.tenant_id === 'string' &&
    value.tenant_id.length > 0 &&
    isDateTime(value.timestamp) &&
    typeof value.event_type === 'string' &&
    /^[a-z][a-z0-9_-]*(\.[A-Z][A-Za-z0-9]*)+$/.test(value.event_type) &&
    typeof value.schema_version === 'string' &&
    value.schema_version.length > 0 &&
    typeof value.source_module === 'string' &&
    value.source_module.length > 0 &&
    typeof metadata.correlation_id === 'string' &&
    metadata.correlation_id.length > 0 &&
    metadata.correlation_id.length <= 128 &&
    ['traceparent', 'causation_id', 'idempotency_key', 'content_type'].every(
      (key) => metadata[key] === undefined || typeof metadata[key] === 'string',
    ) &&
    (value.occurred_at === undefined || isDateTime(value.occurred_at))
  );
}

export async function publishTenantEvent(
  input: {
    readonly principal: EventPublisherPrincipal;
    readonly tenantId: string;
    readonly idempotencyKey: string;
    readonly body: unknown;
  },
  dependencies: {
    readonly registry: EventRegistry;
    readonly unitOfWork: EventPublicationUnitOfWork;
    readonly fingerprintKey: string;
  },
): Promise<EventAcceptance> {
  if (
    input.principal.tenantId !== input.tenantId ||
    !input.principal.roles.some(
      (role) => role === 'tenant_admin' || role === 'developer',
    )
  ) {
    throw new AuthorizationError('Tenant publication authority is required.');
  }
  if (!input.idempotencyKey.trim() || input.idempotencyKey.length > 255) {
    throw new ValidationError('Idempotency key is required.');
  }
  if (!validEnvelope(input.body)) {
    throw new ValidationError(
      'Invalid integration event envelope.',
      'EVENT_SCHEMA_INVALID',
    );
  }
  if (input.body.tenant_id !== input.principal.tenantId) {
    throw new AuthorizationError(
      'Event tenant does not match the authenticated tenant.',
      'TENANT_CONTEXT_MISMATCH',
    );
  }
  const eventType = input.body.event_type;
  const schemaVersion = input.body.schema_version;
  const sourceModule = input.body.source_module;
  const eventId = input.body.event_id;
  if (
    typeof eventType !== 'string' ||
    typeof schemaVersion !== 'string' ||
    typeof sourceModule !== 'string' ||
    typeof eventId !== 'string'
  ) {
    throw new ValidationError(
      'Invalid integration event envelope.',
      'EVENT_SCHEMA_INVALID',
    );
  }
  const entry = dependencies.registry.get(eventType, schemaVersion);
  if (entry === null || entry.contract.sourceModuleId !== sourceModule) {
    throw new ValidationError(
      'The event contract is not registered.',
      'EVENT_SCHEMA_INVALID',
    );
  }
  const serialized = JSON.stringify(
    input.body,
    (_key: string, value: unknown) =>
      isRecord(value)
        ? Object.fromEntries(
            Object.entries(value).sort(([a], [b]) => a.localeCompare(b)),
          )
        : value,
  );
  const fingerprint = createHmac('sha256', dependencies.fingerprintKey)
    .update('publishTenantEvent\0')
    .update(serialized)
    .digest('hex');
  const result = await dependencies.unitOfWork.accept({
    principalId: input.principal.principalId,
    tenantId: input.tenantId,
    idempotencyKey: input.idempotencyKey,
    fingerprint,
    eventId,
    publisherModuleId: sourceModule,
    payload: input.body,
  });
  if (result === 'idempotency_conflict') {
    throw new BusinessRuleError(
      'Idempotency key was reused.',
      'IDEMPOTENCY_CONFLICT',
    );
  }
  if (result === 'event_conflict') {
    throw new BusinessRuleError(
      'Event identity was already accepted.',
      'EVENT_CONFLICT',
    );
  }
  return result;
}
