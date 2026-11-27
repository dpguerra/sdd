import { StandardsVersion } from '../domain/standards-models';

export interface StandardsAffectedModule {
  readonly moduleInstallationId: string;
  readonly currentStandardsVersion: string;
  readonly affected: boolean;
  readonly violations: readonly string[];
}

export interface StandardsImpactPreview {
  readonly targetVersion: StandardsVersion;
  readonly affectedModules: readonly StandardsAffectedModule[];
  readonly mutation: false;
}

export function previewStandardsImpact(
  target: StandardsVersion,
  modules: readonly StandardsAffectedModule[],
): StandardsImpactPreview {
  const affected = modules
    .filter((module) => module.affected)
    .map((module) =>
      Object.freeze({
        ...module,
        violations: Object.freeze([...module.violations]),
      }),
    );
  return Object.freeze({
    targetVersion: Object.freeze({
      ...target,
      breakingChanges: Object.freeze([...target.breakingChanges]),
    }),
    affectedModules: Object.freeze(affected),
    mutation: false,
  });
}
