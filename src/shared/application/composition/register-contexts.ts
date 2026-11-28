import { ValidationError } from '../errors/error-hierarchy';

export interface RuntimeSettings {
  readonly databaseUrl: string;
  readonly platformJwtSigningKey: string;
}

export function resolveRuntimeSettings(
  environment: NodeJS.ProcessEnv,
): RuntimeSettings {
  const databaseUrl = environment.DATABASE_URL;
  const platformJwtSigningKey = environment.PLATFORM_JWT_SIGNING_KEY;
  if (!databaseUrl?.trim()) {
    throw new ValidationError('DATABASE_URL is required.');
  }
  if (!platformJwtSigningKey || platformJwtSigningKey.length < 32) {
    throw new ValidationError('PLATFORM_JWT_SIGNING_KEY must be at least 32 characters.');
  }
  return { databaseUrl, platformJwtSigningKey };
}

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
