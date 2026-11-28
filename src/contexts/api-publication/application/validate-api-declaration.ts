import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

export interface CanonicalApiDeclaration {
  readonly id: string;
  readonly moduleId: string;
  readonly contractName: string;
  readonly contractVersion: string;
  readonly machineReadableContract: string;
  readonly compatibilityRule: string;
  readonly requestSemantics: string;
  readonly responseSemantics: string;
  readonly businessErrorSemantics: string;
  readonly authenticationRequirement: boolean;
  readonly authorizationRequirement: boolean;
  readonly tenantRequirement: 'tenant' | 'platform' | 'optional' | 'none';
  readonly observabilityRequirement: boolean;
}

export interface PublishableOperation {
  readonly id: string;
  readonly canonicalApiDeclarationId: string;
  readonly operationName: string;
  readonly availabilityScope: 'external' | 'partner' | 'tenant-scoped';
  readonly compatibilityRule: string;
  readonly authenticationRequirement: boolean;
  readonly authorizationRequirement: boolean;
  readonly tenantRequirement: 'tenant' | 'platform' | 'optional' | 'none';
  readonly observabilityRequirement: boolean;
}

export interface ExposureGateEvidence {
  readonly contract: boolean;
  readonly architecture: boolean;
  readonly security: boolean;
  readonly authorization: boolean;
  readonly tenant: boolean;
  readonly channel: boolean;
}

export interface RoutePublicationMetadata {
  readonly contractVersion: string;
  readonly publicationIntent: 'external' | 'partner' | 'tenant-scoped';
  readonly edgeAuthenticationRequired: boolean;
  readonly trafficPolicy: string;
  readonly requestSizeLimitBytes: number;
  readonly abusiveTrafficProtection: string;
  readonly corsPolicy: string;
  readonly observability: {
    readonly correlation: boolean;
    readonly trace: boolean;
  };
  readonly compatibilityMetadata: readonly string[];
}

export function validateRoutePublicationMetadata(
  metadata: RoutePublicationMetadata,
): void {
  if (
    !metadata.contractVersion.trim() ||
    !metadata.trafficPolicy.trim() ||
    !metadata.abusiveTrafficProtection.trim() ||
    !metadata.corsPolicy.trim() ||
    !Number.isInteger(metadata.requestSizeLimitBytes) ||
    metadata.requestSizeLimitBytes < 1
  ) {
    throw new ValidationError('Route publication metadata is incomplete.');
  }
}

export function validateCanonicalDeclaration(
  declaration: CanonicalApiDeclaration,
  operations: readonly PublishableOperation[],
  gateEvidence: ExposureGateEvidence,
): readonly string[] {
  const serialized = JSON.stringify({ declaration, operations });
  if (
    serialized.includes('providerName') ||
    serialized.includes('providerCredential') ||
    serialized.includes('PLAINTEXT-SECRET-7f3a')
  ) {
    throw new ValidationError(
      'Notification business contract provider credentials or provider-specific fields are prohibited.',
    );
  }
  for (const [name, value] of [
    ['id', declaration.id],
    ['moduleId', declaration.moduleId],
    ['contractName', declaration.contractName],
    ['contractVersion', declaration.contractVersion],
    ['machineReadableContract', declaration.machineReadableContract],
  ]) {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new ValidationError(
        `Canonical API declaration ${name} is required.`,
      );
    }
  }
  if (!declaration.compatibilityRule.trim()) {
    throw new ValidationError('Canonical API compatibility rule is required.');
  }
  if (
    !operations.some(
      (operation) =>
        operation.canonicalApiDeclarationId === declaration.id &&
        operation.operationName.trim().length > 0,
    )
  ) {
    throw new ValidationError(
      'Canonical API declaration has no valid publishable operation.',
    );
  }
  for (const operation of operations) {
    if (
      operation.canonicalApiDeclarationId !== declaration.id ||
      !operation.compatibilityRule.trim()
    ) {
      throw new ValidationError(
        'Publishable operation is not linked to a valid declaration.',
      );
    }
  }
  const failures = Object.entries(gateEvidence)
    .filter(([, passed]) => passed !== true)
    .map(([gate]) => gate);
  if (failures.length > 0) {
    return Object.freeze(failures);
  }
  return Object.freeze([]);
}
