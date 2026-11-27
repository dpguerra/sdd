import { DomainError } from '../../../shared/domain/domain-error';

export class EventOrderingError extends DomainError {
  constructor(message: string) {
    super(message, 'EVENT_ORDERING_VIOLATION');
  }
}

export class EventOrderingGate {
  private readonly lastSequenceByKey = new Map<string, number>();

  async applyInOrder<T>(
    orderingKey: string,
    sequence: number,
    effect: () => Promise<T>,
  ): Promise<
    | {
        readonly outcome: 'applied';
        readonly sequence: number;
        readonly value: T;
      }
    | { readonly outcome: 'rejected'; readonly sequence: number }
  > {
    if (!orderingKey.trim()) {
      throw new EventOrderingError('Ordering key is required.');
    }
    if (!Number.isInteger(sequence) || sequence < 1) {
      throw new EventOrderingError(
        'Event sequence must be a positive integer.',
      );
    }
    const lastSequence = this.lastSequenceByKey.get(orderingKey);
    if (lastSequence !== undefined && sequence <= lastSequence) {
      return { outcome: 'rejected', sequence };
    }
    this.lastSequenceByKey.set(orderingKey, sequence);
    try {
      const value = await effect();
      return { outcome: 'applied', sequence, value };
    } catch (error) {
      if (this.lastSequenceByKey.get(orderingKey) === sequence) {
        if (lastSequence === undefined) {
          this.lastSequenceByKey.delete(orderingKey);
        } else {
          this.lastSequenceByKey.set(orderingKey, lastSequence);
        }
      }
      throw error;
    }
  }

  current(orderingKey: string): number | null {
    return this.lastSequenceByKey.get(orderingKey) ?? null;
  }
}
