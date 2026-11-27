import { ValidationError } from '../../../shared/application/errors/error-hierarchy';
import {
  StandardsGrace,
} from '../domain/standards-models';

export interface InstalledModuleForStandards {
  readonly moduleInstallationId: string;
  readonly installedAt: string;
  readonly status: 'pending' | 'installing' | 'active' | 'degraded' | 'stopped' | 'upgrading' | 'uninstalling' | 'uninstalled' | 'failed';
  readonly isCore: boolean;
  readonly standardsGraceId: string | null;
  readonly violatesCurrentStandards: boolean;
  readonly dependencyModuleIds: readonly string[];
}

export function validateNewInstallationAgainstStandards(
  installedAt: string,
  grace: StandardsGrace | null,
  meetsCurrentStandards: boolean,
): boolean {
  const installedMs = Date.parse(installedAt);
  if (!Number.isFinite(installedMs)) {
    throw new ValidationError('Module installation timestamp is invalid.');
  }
  if (grace !== null) {
    const starts = Date.parse(grace.startedAt);
    if (!Number.isFinite(starts) || !Number.isFinite(Date.parse(grace.expiresAt))) {
      throw new ValidationError('Standards grace timestamps are invalid.');
    }
    if (installedMs < starts) return true;
    if (installedMs >= starts && !meetsCurrentStandards) return false;
  }
  return meetsCurrentStandards;
}

export function enforceStandardsGrace(
  now: string,
  grace: StandardsGrace,
  modules: readonly InstalledModuleForStandards[],
): readonly string[] {
  const nowMs = Date.parse(now);
  const expiryMs = Date.parse(grace.expiresAt);
  if (!Number.isFinite(nowMs) || !Number.isFinite(expiryMs)) {
    throw new ValidationError('Standards grace timestamps are invalid.');
  }
  if (nowMs < expiryMs) return Object.freeze([]);
  const disabled = new Set<string>();
  for (const module of modules) {
    if (
      !module.isCore &&
      module.status !== 'uninstalled' &&
      module.violatesCurrentStandards &&
      (grace.coveredInstallationIds.includes(module.moduleInstallationId) ||
        (module.standardsGraceId !== null &&
          module.standardsGraceId === grace.id))
    ) {
      disabled.add(module.moduleInstallationId);
    }
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const module of modules) {
      if (
        !module.isCore &&
        !disabled.has(module.moduleInstallationId) &&
        module.dependencyModuleIds.some((dependency) => disabled.has(dependency))
      ) {
        disabled.add(module.moduleInstallationId);
        changed = true;
      }
    }
  }
  return Object.freeze(
    [...disabled].sort(),
  );
}
