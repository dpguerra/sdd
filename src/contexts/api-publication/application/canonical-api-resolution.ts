import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

export interface CanonicalCapabilityDeclaration {
  readonly moduleId: string;
  readonly contractVersion: string;
  readonly operationId: string;
  readonly capabilityId: string;
  readonly retrySafety: 'idempotent' | 'requires-key' | 'unsafe';
  readonly tenantRequirement: 'tenant' | 'platform' | 'optional' | 'none';
  readonly authorizationAction: string;
}

export interface CanonicalCapabilityRegistry {
  resolve(
    contractVersion: string,
    operationId: string,
  ): CanonicalCapabilityDeclaration | null;
}

export interface CanonicalCapabilityResolution {
  readonly declaration: CanonicalCapabilityDeclaration;
  readonly contractVersion: string;
  readonly operationId: string;
}

export function resolveCanonicalCapability(
  registry: CanonicalCapabilityRegistry,
  contractVersion: string,
  operationId: string,
): CanonicalCapabilityResolution {
  if (!contractVersion.trim() || !operationId.trim()) {
    throw new ValidationError(
      'Canonical contract version and operation are required.',
    );
  }
  const declaration = registry.resolve(contractVersion, operationId);
  if (declaration === null) {
    throw new ValidationError(
      'Supported canonical capability contract was not found.',
    );
  }
  if (
    declaration.contractVersion !== contractVersion ||
    declaration.operationId !== operationId
  ) {
    throw new ValidationError(
      'Canonical capability resolution mismatch.',
    );
  }
  return Object.freeze({
    declaration: Object.freeze({ ...declaration }),
    contractVersion,
    operationId,
  });
}
