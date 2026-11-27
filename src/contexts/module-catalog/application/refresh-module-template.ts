import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

export interface StandardsVersion {
  readonly version: string;
  readonly releaseDate: string;
  readonly breakingChanges: readonly string[];
  readonly migrationGuide: string;
}

export interface RefreshDecision {
  readonly outcome: 'compatible' | 'lifecycle_gate' | 'core_change_required';
  readonly fromVersion: string;
  readonly toVersion: string;
  readonly reason: string;
}

export function refreshModuleTemplate(
  current: StandardsVersion,
  target: StandardsVersion,
  compatibleChanges: readonly string[],
): RefreshDecision {
  if (
    !/^\d+\.\d+\.\d+$/.test(current.version) ||
    !/^\d+\.\d+\.\d+$/.test(target.version)
  ) {
    throw new ValidationError('Standards versions must use semantic versions.');
  }
  const [currentMajor] = current.version.split('.').map(Number);
  const [targetMajor] = target.version.split('.').map(Number);
  if (targetMajor !== currentMajor) {
    return {
      outcome: 'lifecycle_gate',
      fromVersion: current.version,
      toVersion: target.version,
      reason:
        'Major standards changes require migration and lifecycle approval.',
    };
  }
  if (target.breakingChanges.length > 0) {
    return {
      outcome: 'core_change_required',
      fromVersion: current.version,
      toVersion: target.version,
      reason:
        'Breaking standards changes require an explicit Core capability change.',
    };
  }
  if (compatibleChanges.length > 0) {
    return {
      outcome: 'compatible',
      fromVersion: current.version,
      toVersion: target.version,
      reason:
        'Compatible template metadata changes require no Core source edit.',
    };
  }
  return {
    outcome: 'compatible',
    fromVersion: current.version,
    toVersion: target.version,
    reason: 'The module remains compatible with the target standards version.',
  };
}
