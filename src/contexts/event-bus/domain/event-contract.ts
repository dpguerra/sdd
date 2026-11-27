import { EventDomainError } from './domain-event';

export interface EventContract {
  readonly eventType: string;
  readonly schemaVersion: string;
  readonly sourceModuleId: string;
  readonly orderingKey?: string;
  readonly sequenceField?: string;
}

export function defineEventContract(
  eventType: string,
  schemaVersion: string,
  sourceModuleId: string,
  ordering?: { readonly key: string; readonly sequenceField: string },
): EventContract {
  if (
    !/^[a-z][a-z0-9_-]*\.[A-Z][A-Za-z0-9]*$/.test(eventType) ||
    !/^\d+\.\d+\.\d+$/.test(schemaVersion) ||
    !sourceModuleId.trim()
  ) {
    throw new EventDomainError('Event contract identity is invalid.');
  }
  if (
    ordering !== undefined &&
    (!ordering.key.trim() || !ordering.sequenceField.trim())
  ) {
    throw new EventDomainError('Ordering key and sequence field are required.');
  }
  return Object.freeze({
    eventType,
    schemaVersion,
    sourceModuleId,
    ...(ordering === undefined
      ? {}
      : {
          orderingKey: ordering.key,
          sequenceField: ordering.sequenceField,
        }),
  });
}

export function contractsCompatible(
  publisher: EventContract,
  subscriber: EventContract,
): boolean {
  return (
    publisher.eventType === subscriber.eventType &&
    publisher.schemaVersion === subscriber.schemaVersion
  );
}
