import { DomainError } from '../../../shared/domain/domain-error';

export class EventDomainError extends DomainError {
  constructor(message: string) {
    super(message, 'EVENT_DOMAIN_VIOLATION');
  }
}

export interface DomainEventInput {
  readonly eventId: string;
  readonly aggregateId: string;
  readonly tenantId: string;
  readonly timestamp: string;
  readonly eventType: string;
  readonly data: Readonly<Record<string, unknown>>;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly schemaVersion: string;
  readonly sourceModuleId: string;
  readonly correlationId: string;
}

export interface DomainEvent extends DomainEventInput {
  readonly eventId: string;
}

export function createDomainEvent(input: DomainEventInput): DomainEvent {
  if (
    !input.eventId.trim() ||
    !input.aggregateId.trim() ||
    !input.tenantId.trim() ||
    !input.eventType.trim() ||
    !input.schemaVersion.trim() ||
    !input.sourceModuleId.trim() ||
    !input.correlationId.trim() ||
    !Number.isFinite(Date.parse(input.timestamp))
  ) {
    throw new EventDomainError('Domain event metadata is incomplete.');
  }
  if (
    !/^[a-z][a-z0-9_-]*\.[A-Z][A-Za-z0-9]*$/.test(input.eventType) ||
    !/^\d+\.\d+\.\d+$/.test(input.schemaVersion)
  ) {
    throw new EventDomainError('Event type or schema version is unsupported.');
  }
  if (
    typeof input.data !== 'object' ||
    input.data === null ||
    typeof input.metadata !== 'object' ||
    input.metadata === null
  ) {
    throw new EventDomainError(
      'Domain event payload must be plain metadata and data.',
    );
  }
  return Object.freeze({
    eventId: input.eventId,
    aggregateId: input.aggregateId,
    tenantId: input.tenantId,
    timestamp: new Date(input.timestamp).toISOString(),
    eventType: input.eventType,
    data: Object.freeze({ ...input.data }),
    metadata: Object.freeze({
      ...input.metadata,
      correlation_id: input.correlationId,
    }),
    schemaVersion: input.schemaVersion,
    sourceModuleId: input.sourceModuleId,
    correlationId: input.correlationId,
  });
}
