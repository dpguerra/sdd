export interface PrivatePersistenceAdapterContract {
  readonly implementationBlockedUntil: 'G-PERSIST-001/002';
  readonly ownerOnly: true;
  readonly migrationOwnerRequired: true;
}

export const PRIVATE_PERSISTENCE_ADAPTER_CONTRACT = Object.freeze({
  implementationBlockedUntil: 'G-PERSIST-001/002',
  ownerOnly: true,
  migrationOwnerRequired: true,
} satisfies PrivatePersistenceAdapterContract);
