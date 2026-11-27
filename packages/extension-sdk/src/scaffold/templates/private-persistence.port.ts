export interface PrivatePersistencePort {
  readonly ownerModuleId: string;
  readonly logicalBoundary: string;
  readonly tenantScoped: boolean;
}

export interface PrivatePersistenceRepository {
  readonly owner: PrivatePersistencePort;
  findById<T>(tenantId: string | null, id: string): Promise<T | null>;
  save<T>(tenantId: string | null, value: T): Promise<void>;
}
