export interface DerivedProjectionContract {
  readonly ownerModuleId: string;
  readonly sourceModuleId: string;
  readonly subscriptionId: string;
  readonly tenantId: string;
  readonly eventId: string;
  readonly authoritative: false;
  readonly duplicateSafe: true;
}

export function deriveProjection(
  input: DerivedProjectionContract,
): Readonly<DerivedProjectionContract> {
  if (
    !input.ownerModuleId ||
    !input.sourceModuleId ||
    input.ownerModuleId === input.sourceModuleId
  ) {
    throw new Error(
      'Projection owner must differ from the authoritative source owner.',
    );
  }
  return Object.freeze({ ...input, authoritative: false, duplicateSafe: true });
}

export type DerivedProjectionDeliveryDisposition =
  | 'applied'
  | 'duplicate'
  | 'tenant-mismatch'
  | 'incompatible-version'
  | 'stale'
  | 'incomplete'
  | 'rebuild-required';

export interface DerivedProjectionDelivery {
  readonly tenantId: string;
  readonly eventTenantId: string;
  readonly eventId: string;
  readonly eventVersion: string;
  readonly supportedVersion: string;
  readonly duplicate: boolean;
  readonly stale: boolean;
  readonly incomplete: boolean;
  readonly rebuildRequired: boolean;
}

export function evaluateProjectionDelivery(
  delivery: DerivedProjectionDelivery,
): DerivedProjectionDeliveryDisposition {
  if (!delivery.tenantId || delivery.tenantId !== delivery.eventTenantId) {
    return 'tenant-mismatch';
  }
  if (delivery.duplicate) return 'duplicate';
  if (delivery.eventVersion !== delivery.supportedVersion) {
    return 'incompatible-version';
  }
  if (delivery.rebuildRequired) return 'rebuild-required';
  if (delivery.incomplete) return 'incomplete';
  if (delivery.stale) return 'stale';
  return 'applied';
}
