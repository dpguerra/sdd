import { ValidationError } from '../errors/error-hierarchy';

export interface BoundedContextRegistration<T> {
  readonly name: string;
  readonly module: T;
}

export function registerContexts<T>(
  contexts: readonly BoundedContextRegistration<T>[],
): readonly BoundedContextRegistration<T>[] {
  if (
    contexts.some((context) => !context.name.trim()) ||
    new Set(contexts.map((context) => context.name)).size !== contexts.length ||
    new Set(contexts.map((context) => context.module)).size !== contexts.length
  ) {
    throw new ValidationError('A bounded context cannot be registered twice.');
  }

  return [...contexts];
}
