import { describe, expect, it } from 'vitest';
import {
  certifyPersistenceEvidence,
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
        publishedContracts: [],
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
        publishedContracts: [],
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
        publishedContracts: [],
      }).length,
    ).toBeGreaterThan(0);
  });

  it('FR-107 rejects Gateway access to private module persistence', () => {
    expect(() =>
      rejectForbiddenPersistenceReference(
        'api-gateway',
        'module-b.private_schema',
      ),
    ).toThrow(/Cross-module persistence access rejected/);
  });

  it('FR-114 keeps analytics copies derived and rejects cross-module private reads', () => {
    const derived = certifyPersistenceEvidence({
      ownerModuleId: 'module-a',
      migrationOwner: 'module-a',
      runtimeRole: 'module-a',
      migrationRole: 'module-a-migration',
      tenantScoped: true,
      crossModuleAccessAttempts: [],
      persistedCopies: [{
        kind: 'analytics',
        tenantScoped: true,
        classification: 'confidential',
        retentionGoverned: true,
        accessControlled: true,
        aes256Protection: 'present',
      }],
      copyProtectionGate: 'closed',
    });
    expect(derived).toEqual([]);

    const prohibited = certifyPersistenceEvidence({
      ownerModuleId: 'module-a',
      migrationOwner: 'module-a',
      runtimeRole: 'module-a',
      migrationRole: 'module-a-migration',
      tenantScoped: true,
      crossModuleAccessAttempts: ['tenant-b-marker:module-b.private_table'],
      persistedCopies: [],
      copyProtectionGate: 'closed',
    });
    expect(prohibited.map((finding) => finding.remediation).join(' ')).toContain(
      'Reject',
    );
  });
});
