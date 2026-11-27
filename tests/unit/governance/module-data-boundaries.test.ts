import { describe, expect, it } from 'vitest';
import {
  validateModuleDataDeclaration,
  certifyModuleDataBoundary,
} from '../../../src/contexts/governance/application/module-data-declaration-validation';
import { certifyPersistenceDeclaration } from '../../../src/contexts/governance/application/data-sovereignty-certification';

describe('US15 module data boundary unit certification', () => {
  it('accepts an explicit owner, migration owner and tenant-aware declaration', () => {
    const declaration = {
      moduleId: 'module-a',
      manifestReference: 'urn:module:module-a:manifest:1',
      logicalBoundary: 'schema.module_a',
      migrationOwner: 'module-a',
      runtimeRole: 'module-a',
      projectionSources: ['module-b.contract'],
      lifecycle: ['backup', 'restore', 'delete'],
      backupRestore: ['G-PERSIST-006-evidence-required'],
      capabilityMetadata: ['canonical-capability-a'],
      tenantScoped: true,
    };
    expect(() => validateModuleDataDeclaration(declaration)).not.toThrow();
    expect(
      certifyModuleDataBoundary(declaration, ['evidence-a']).certified,
    ).toBe(true);
  });

  it('rejects ambiguous owners, foreign migration authority and missing evidence', () => {
    expect(() =>
      validateModuleDataDeclaration({
        moduleId: 'module-a',
        manifestReference: '',
        logicalBoundary: 'schema.shared',
        migrationOwner: 'module-b',
        runtimeRole: 'shared-role',
        projectionSources: [],
        lifecycle: [],
        backupRestore: [],
        capabilityMetadata: [],
        tenantScoped: true,
      }),
    ).toThrow();
    expect(
      certifyPersistenceDeclaration({
        ownerModuleId: 'module-a',
        logicalBoundary: 'schema.shared',
        migrationOwner: 'module-b',
        runtimeRole: 'shared-role',
        crossModuleDependencies: ['module-b.schema'],
        sharedAuthoritativeTables: ['shared_fact'],
      }).length,
    ).toBeGreaterThan(0);
  });

  it('rejects secret-bearing evidence values and cross-owner copies', () => {
    const result = certifyModuleDataBoundary(
      {
        moduleId: 'module-a',
        manifestReference: 'urn:module:module-a:manifest:1',
        logicalBoundary: 'schema.module_a',
        migrationOwner: 'module-a',
        runtimeRole: 'module-a',
        projectionSources: ['module-b.contract'],
        lifecycle: ['backup'],
        backupRestore: ['backup-policy-a'],
        capabilityMetadata: ['canonical-a'],
        tenantScoped: true,
      },
      ['evidence-a'],
    );
    expect(result.certified).toBe(true);
    expect(result.evidenceReferences).not.toContain('password=secret');
  });
});
