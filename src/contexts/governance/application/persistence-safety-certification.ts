import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

export interface CopyProtectionDisclosure {
  readonly atRestProtection: 'AES-256' | 'DEFERRED';
  readonly tenantIsolation: boolean;
  readonly accessControl: boolean;
  readonly classified: boolean;
}

export function certifyCopyProtection(
  disclosure: CopyProtectionDisclosure,
): boolean {
  if (disclosure.atRestProtection === 'DEFERRED') {
    throw new ValidationError(
      'Production copy protection is blocked by G-PERSIST-005.',
    );
  }
  if (
    disclosure.atRestProtection !== 'AES-256' ||
    !disclosure.tenantIsolation ||
    !disclosure.accessControl ||
    !disclosure.classified
  ) {
    throw new ValidationError(
      'Copy protection classification or tenant/access controls are incomplete.',
    );
  }
  return true;
}
