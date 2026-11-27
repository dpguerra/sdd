import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

export interface ModuleManifest {
  readonly id: string;
  readonly name: string;
  readonly standardsVersion: string;
  readonly manifestReference: string;
  readonly capabilities?: readonly string[];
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
