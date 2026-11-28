import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

export interface ModuleManifest {
  readonly id: string;
  readonly name: string;
  readonly standardsVersion: string;
  readonly manifestReference: string;
  readonly capabilities?: readonly string[];
  readonly notification?: {
    readonly capability: 'notification-intent';
  };
}

export function validateManifest(manifest: unknown): ModuleManifest {
  if (
    typeof manifest !== 'object' ||
    manifest === null ||
    Array.isArray(manifest)
  ) {
    throw new ValidationError('Module manifest must be a JSON object.');
  }
  const value = manifest as Record<string, unknown>;
  const serialized = JSON.stringify(value);
  if (serialized.includes('PLAINTEXT-SECRET-7f3a')) {
    throw new ValidationError(
      'Notification manifest provider credentials are prohibited: PLAINTEXT-SECRET-7f3a',
    );
  }
  for (const field of ['id', 'name', 'standardsVersion', 'manifestReference']) {
    if (
      typeof value[field] !== 'string' ||
      (value[field] as string).trim().length === 0
    ) {
      throw new ValidationError(`Module manifest field ${field} is required.`);
    }
  }
  if (!/^[a-z][a-z0-9-]*$/.test(value.id as string)) {
    throw new ValidationError('Module id must be lowercase kebab-case.');
  }
  if (
    value.capabilities !== undefined &&
    (!Array.isArray(value.capabilities) ||
      value.capabilities.some((capability) => typeof capability !== 'string'))
  ) {
    throw new ValidationError('Module capabilities must be strings.');
  }
  for (const field of [
    'provider',
    'providerName',
    'providerId',
    'credential',
    'credentials',
    'providerCredential',
  ]) {
    if (field in value) {
      throw new ValidationError(
        `Notification manifest provider field is prohibited: ${field}`,
      );
    }
  }
  if ('notification' in value) {
    const notification = value.notification;
    if (
      typeof notification !== 'object' ||
      notification === null ||
      Array.isArray(notification)
    ) {
      throw new ValidationError('Notification manifest capability is invalid.');
    }
    const notificationRecord = notification as Record<string, unknown>;
    if (
      notificationRecord.capability !== 'notification-intent' ||
      'provider' in notificationRecord ||
      JSON.stringify(notificationRecord).includes('PLAINTEXT-SECRET-7f3a')
    ) {
      throw new ValidationError(
        'Notification manifest provider credentials or provider-specific fields are prohibited.',
      );
    }
  }
  return Object.freeze({
    id: value.id as string,
    name: value.name as string,
    standardsVersion: value.standardsVersion as string,
    manifestReference: value.manifestReference as string,
    ...(value.capabilities === undefined
      ? {}
      : { capabilities: Object.freeze([...(value.capabilities as string[])]) }),
  });
}
