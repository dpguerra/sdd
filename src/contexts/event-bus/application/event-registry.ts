import { EventContract } from '../domain/event-contract';
import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

export interface EventRegistryEntry {
  readonly contract: EventContract;
  readonly documentation: string;
  readonly compatibility: readonly string[];
}

export class EventRegistry {
  private readonly entries = new Map<string, EventRegistryEntry>();

  register(
    contract: EventContract,
    documentation: string,
    compatibility: readonly string[] = [],
  ): EventRegistryEntry {
    const key = `${contract.eventType}@${contract.schemaVersion}`;
    if (this.entries.has(key)) {
      throw new ValidationError('Event contract is already registered.');
    }
    const entry = Object.freeze({
      contract: Object.freeze({ ...contract }),
      documentation,
      compatibility: Object.freeze([...compatibility]),
    });
    this.entries.set(key, entry);
    return entry;
  }

  get(eventType: string, schemaVersion: string): EventRegistryEntry | null {
    return this.entries.get(`${eventType}@${schemaVersion}`) ?? null;
  }

  list(): readonly EventRegistryEntry[] {
    return Object.freeze([...this.entries.values()]);
  }
}
