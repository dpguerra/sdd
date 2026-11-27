import { ModuleDefinition } from '../domain/module-catalog-models';

export interface ModuleCatalogFilter {
  readonly query?: string;
  readonly currentVersion?: string;
}

export interface ModuleCatalogStore {
  list(filter: ModuleCatalogFilter): Promise<readonly ModuleDefinition[]>;
  get(id: string): Promise<ModuleDefinition | null>;
}

export function filterModuleCatalog(
  modules: readonly ModuleDefinition[],
  filter: ModuleCatalogFilter,
): readonly ModuleDefinition[] {
  return Object.freeze(
    modules.filter((module) => {
      if (
        filter.currentVersion !== undefined &&
        module.currentVersion !== filter.currentVersion
      ) {
        return false;
      }
      if (filter.query !== undefined) {
        const query = filter.query.trim().toLowerCase();
        if (
          query &&
          !`${module.id} ${module.description} ${module.manifestReference}`
            .toLowerCase()
            .includes(query)
        ) {
          return false;
        }
      }
      return true;
    }),
  );
}
