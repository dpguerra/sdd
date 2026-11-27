import { describe, expect, it } from 'vitest';
import {
  certifyPersistenceDeclaration,
  rejectForbiddenPersistenceReference,
} from '../../../src/contexts/governance/application/data-sovereignty-certification';
import { declareDataOwner } from '../../../src/contexts/governance/domain/data-ownership';

describe('US14 private persistence boundaries', () => {
  it('accepts a single owner with owner-only migration and runtime identity', () => {
    expect(
      certifyPersistenceDeclaration({
        ownerModuleId: 'module-a',
        logicalBoundary: 'schema.module_a',
        migrationOwner: 'module-a',
        runtimeRole: 'module-a',
        crossModuleDependencies: [],
        sharedAuthoritativeTables: [],
      }),
    ).toEqual([]);
  });

  it('rejects cross-module SQL, repositories, writes, migrations and shared tables', () => {
    expect(
      certifyPersistenceDeclaration({
        ownerModuleId: 'module-a',
        logicalBoundary: 'schema.module_a',
        migrationOwner: 'module-b',
        runtimeRole: 'shared-role',
        crossModuleDependencies: ['module-b.repository', 'module-b.schema'],
        sharedAuthoritativeTables: ['shared_business_fact'],
      }).length,
    ).toBeGreaterThan(0);
    expect(() =>
      rejectForbiddenPersistenceReference(
        'module-a/application',
        'module-b.private_schema',
      ),
    ).toThrow(/Cross-module persistence access rejected/);
  });

  it('requires exactly one authoritative owner and derived source attribution', () => {
    expect(
      declareDataOwner({
        moduleId: 'module-a',
        owner: 'authoritative',
        logicalBoundary: 'schema.module_a',
        sourceModuleId: null,
        tenantScoped: true,
      }).owner,
    ).toBe('authoritative');
    expect(
      declareDataOwner({
        moduleId: 'module-a',
        owner: 'derived',
        logicalBoundary: 'schema.module_a',
        sourceModuleId: 'module-b',
        tenantScoped: true,
      }).sourceModuleId,
    ).toBe('module-b');
  });

  it('rejects privileged cross-module runtime or migration identities', () => {
    expect(
      certifyPersistenceDeclaration({
        ownerModuleId: 'module-a',
        logicalBoundary: 'schema.module_a',
        migrationOwner: 'platform',
        runtimeRole: 'platform_superuser',
        crossModuleDependencies: [],
        sharedAuthoritativeTables: [],
      }).length,
    ).toBeGreaterThan(0);
  });
});
