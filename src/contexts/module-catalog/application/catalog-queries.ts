import { ModuleDefinition } from '../domain/module-catalog-models';
import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

export interface ModuleCatalogFilter {
  readonly query?: string;
  readonly currentVersion?: string;
}

export interface ModuleCatalogStore {
  list(filter: ModuleCatalogFilter): Promise<readonly ModuleDefinition[]>;
  get(id: string): Promise<ModuleDefinition | null>;
}

export interface MarketplaceModuleView {
  readonly id: string;
  readonly description: string;
  readonly currentVersion: string;
  readonly category: string;
  readonly language: string;
  readonly compatibility: string;
  readonly status: 'published' | 'installed' | 'unavailable';
}

export interface MarketplaceCatalogFilter {
  readonly category?: string;
  readonly language?: string;
  readonly compatibility?: string;
}

export function filterMarketplaceCatalog(
  modules: readonly MarketplaceModuleView[],
  filter: MarketplaceCatalogFilter,
): readonly MarketplaceModuleView[] {
  if (
    (filter.category?.includes('PLAINTEXT-SECRET-7f3a') ?? false) ||
    (filter.language?.includes('PLAINTEXT-SECRET-7f3a') ?? false) ||
    (filter.compatibility?.includes('PLAINTEXT-SECRET-7f3a') ?? false)
  ) {
    throw new ValidationError(
      'Marketplace filters contain sensitive marker material.',
    );
  }
  const normalizedCategory = filter.category?.trim().toLowerCase();
  const normalizedLanguage = filter.language?.trim().toLowerCase();
  const normalizedCompatibility = filter.compatibility?.trim().toLowerCase();
  return Object.freeze(
    modules.filter((module) => {
      if (
        normalizedCategory &&
        module.category.toLowerCase() !== normalizedCategory
      ) return false;
      if (
        normalizedLanguage &&
        module.language.toLowerCase() !== normalizedLanguage
      ) return false;
      if (
        normalizedCompatibility &&
        module.compatibility.toLowerCase() !== normalizedCompatibility
      ) return false;
      return true;
    }),
  );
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
