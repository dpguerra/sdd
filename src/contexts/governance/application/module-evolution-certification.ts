import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

export interface ModuleEvolutionFixture {
  readonly moduleId: string;
  readonly declaredStandardsVersion: string;
  readonly compatible: boolean;
  readonly coreSourceModified: boolean;
  readonly foreignPersistenceDependency: boolean;
  readonly secretMarker: string | null;
}

export function certifyModuleEvolution(
  fixture: ModuleEvolutionFixture,
): 'accepted' | 'rejected' {
  if (
    fixture.moduleId.trim().length === 0 ||
    fixture.declaredStandardsVersion.trim().length === 0
  ) {
    throw new ValidationError('Module evolution fixture is incomplete.');
  }
  if (
    fixture.foreignPersistenceDependency ||
    fixture.coreSourceModified ||
    (fixture.secretMarker !== null &&
      fixture.secretMarker.includes('PLAINTEXT-SECRET-7f3a'))
  ) {
    return 'rejected';
  }
  return fixture.compatible ? 'accepted' : 'rejected';
}
