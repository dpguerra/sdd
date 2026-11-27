import { EventDomainError } from './domain-event';

export interface EventContract {
  readonly eventType: string;
  readonly schemaVersion: string;
  readonly sourceModuleId: string;
}

export function defineEventContract(
  eventType: string,
  schemaVersion: string,
  sourceModuleId: string,
): EventContract {
  if (
    !/^[a-z][a-z0-9_-]*\.[A-Z][A-Za-z0-9]*$/.test(eventType) ||
    !/^\d+\.\d+\.\d+$/.test(schemaVersion) ||
    !sourceModuleId.trim()
  ) {
    throw new EventDomainError('Event contract identity is invalid.');
  }
  return Object.freeze({ eventType, schemaVersion, sourceModuleId });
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
