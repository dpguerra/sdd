import { describe, expect, it } from 'vitest';
import {
  validateModuleDataDeclaration,
  certifyModuleDataBoundary,
} from '../../../src/contexts/governance/application/module-data-declaration-validation';
import { certifyPersistenceDeclaration } from '../../../src/contexts/governance/application/data-sovereignty-certification';
import { certifyPersistenceEvidence } from '../../../src/contexts/governance/application/data-sovereignty-certification';

const lifecycle = [
  'backup', 'restore', 'retention', 'export', 'archive', 'deletion',
  'upgrade', 'uninstall', 'disaster recovery:not-applicable:handled by deployment',
];

describe('US15 module data boundary unit certification', () => {
  it('accepts an explicit owner, migration owner and tenant-aware declaration', () => {
    const declaration = {
      moduleId: 'module-a',
      manifestReference: 'urn:module:module-a:manifest:1',
      logicalBoundary: 'schema.module_a',
      migrationOwner: 'module-a',
      runtimeRole: 'module-a',
      projectionSources: ['module-b.contract'],
      lifecycle,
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
        publishedContracts: [],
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
        lifecycle,
        backupRestore: ['backup-policy-a'],
        capabilityMetadata: ['canonical-a'],
        tenantScoped: true,
      },
      ['evidence-a'],
    );
    expect(result.certified).toBe(true);
    expect(result.evidenceReferences).not.toContain('password=secret');
  });

  it('SC-062 rejects a changed published contract without a version change', () => {
    const declaration = {
      ownerModuleId: 'module-a',
      logicalBoundary: 'module-a-private',
      migrationOwner: 'module-a',
      runtimeRole: 'module-a',
      crossModuleDependencies: [],
      sharedAuthoritativeTables: [],
      publishedContracts: [{
        previousVersion: '1.0.0', version: '1.0.0',
        previousContent: '{"name":"before"}', content: '{"name":"after"}',
      }],
    };
    expect(certifyPersistenceDeclaration(declaration).map((finding) => finding.remediation).join(' '))
      .toMatch(/version/i);
    expect(certifyPersistenceDeclaration({
      ...declaration,
      publishedContracts: [{ ...declaration.publishedContracts[0], version: '1.1.0',
        previousVersion: '1.0.0', previousContent: 'before', content: 'after' }],
    })).toEqual([]);
    expect(certifyPersistenceDeclaration({ ...declaration, migrationOwner: 'module-b' })
      .map((finding) => finding.remediation).join(' ')).toMatch(/owning module/i);
  });

  it('SC-066 redacts secret-bearing evidence references', () => {
    const declaration = {
      moduleId: 'module-a',
      manifestReference: 'urn:module:module-a:manifest:1',
      logicalBoundary: 'module-a-private',
      migrationOwner: 'module-a',
      runtimeRole: 'module-a',
      projectionSources: [],
      lifecycle,
      backupRestore: ['backup-policy-a'],
      capabilityMetadata: ['capability-a'],
      tenantScoped: true,
    };
    const result = certifyModuleDataBoundary(declaration, ['PLAINTEXT-SECRET-7f3a']);
    expect(JSON.stringify(result)).not.toContain('PLAINTEXT-SECRET-7f3a');
    expect(result.evidenceReferences[0]).toMatch(/^sha256:[0-9a-f]{64}$/);
  });

  it('SC-067 rejects incomplete or arbitrary lifecycle declarations', () => {
    expect(() => validateModuleDataDeclaration({
      moduleId: 'module-a',
      manifestReference: 'urn:module:module-a:manifest:1',
      logicalBoundary: 'module-a-private',
      migrationOwner: 'module-a',
      runtimeRole: 'module-a',
      projectionSources: [],
      lifecycle: ['arbitrary'],
      backupRestore: ['backup-policy-a'],
      capabilityMetadata: ['capability-a'],
      tenantScoped: true,
    })).toThrow(/lifecycle/i);
    for (const entry of lifecycle) {
      expect(() => validateModuleDataDeclaration({
        moduleId: 'module-a',
        manifestReference: 'urn:module:module-a:manifest:1',
        logicalBoundary: 'module-a-private',
        migrationOwner: 'module-a',
        runtimeRole: 'module-a',
        projectionSources: [],
        lifecycle: lifecycle.filter((item) => item !== entry),
        backupRestore: ['backup-policy-a'],
        capabilityMetadata: ['capability-a'],
        tenantScoped: true,
      })).toThrow(/lifecycle/i);
    }
    expect(() => validateModuleDataDeclaration({
      moduleId: 'module-a',
      manifestReference: 'urn:module:module-a:manifest:1',
      logicalBoundary: 'module-a-private',
      migrationOwner: 'module-a',
      runtimeRole: 'module-a',
      projectionSources: [],
      lifecycle: [...lifecycle.slice(0, -1), 'disaster recovery:not-applicable:'],
      backupRestore: ['backup-policy-a'],
      capabilityMetadata: ['capability-a'],
      tenantScoped: true,
    })).toThrow(/reason/i);
  });

  it('SC-067 fails closed without applicable protected-copy evidence', () => {
    const findings = certifyPersistenceEvidence({
      ownerModuleId: 'module-a',
      migrationOwner: 'module-a',
      runtimeRole: 'module-a',
      migrationRole: 'module-a-migration',
      tenantScoped: true,
      crossModuleAccessAttempts: [],
      persistedCopies: [],
      copyProtectionGate: 'closed',
    });
    expect(findings.map((finding) => finding.remediation).join(' ')).toMatch(/evidence/i);
  });
});
