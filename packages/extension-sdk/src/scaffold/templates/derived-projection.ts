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
