import { describe, expect, it } from 'vitest';
import {
  certifyPersistenceEvidence,
  certifyPersistenceDeclaration,
} from '../../../src/contexts/governance/application/data-sovereignty-certification';

describe('US15 module data boundary certification contract', () => {
  it('passes separately owned logical boundaries and least-privilege identities', () => {
    expect(
      certifyPersistenceEvidence({
        ownerModuleId: 'module-a',
        migrationOwner: 'module-a',
        runtimeRole: 'module-a',
        migrationRole: 'module-a-migration',
        tenantScoped: true,
        crossModuleAccessAttempts: [],
        persistedCopies: [
          {
            kind: 'primary',
            tenantScoped: true,
            classification: 'confidential',
            aes256Protection: 'present',
            retentionGoverned: true,
            accessControlled: true,
          },
        ],
        copyProtectionGate: 'closed',
      }),
    ).toEqual([]);
  });

  it('rejects cross-owner migration, runtime overlap and missing copy protection', () => {
    const findings = certifyPersistenceEvidence({
      ownerModuleId: 'module-a',
      migrationOwner: 'module-b',
      runtimeRole: 'shared-role',
      migrationRole: 'shared-role',
      tenantScoped: true,
      crossModuleAccessAttempts: ['module-b.private-table'],
      persistedCopies: [
        {
          kind: 'projection',
          tenantScoped: false,
          classification: 'restricted',
          aes256Protection: 'missing',
          retentionGoverned: false,
          accessControlled: false,
        },
      ],
      copyProtectionGate: 'G-PERSIST-005',
    });
    expect(findings.length).toBeGreaterThan(0);
    expect(findings.map((finding) => finding.remediation).join(' ')).toContain(
      'G-PERSIST-005',
    );
  });

  it('SC-067 checks retention and access controls for every declared copy kind', () => {
    const kinds = ['primary', 'projection', 'migration', 'backup', 'restore',
      'export', 'archive', 'analytics', 'dead-letter'] as const;
    const persistedCopies = kinds.map((kind) => ({
      kind,
      tenantScoped: true,
      classification: 'confidential' as const,
      aes256Protection: 'present' as const,
      retentionGoverned: true,
      accessControlled: true,
    }));
    const evidence = {
      ownerModuleId: 'module-a',
      migrationOwner: 'module-a',
      runtimeRole: 'module-a',
      migrationRole: 'module-a-migration',
      tenantScoped: true,
      crossModuleAccessAttempts: [],
      persistedCopies,
      copyProtectionGate: 'closed' as const,
    };
    expect(certifyPersistenceEvidence(evidence)).toHaveLength(0);
    for (const kind of kinds) {
      const invalid = persistedCopies.map((copy) =>
        copy.kind === kind ? { ...copy, retentionGoverned: false, accessControlled: false } : copy,
      );
      expect(certifyPersistenceEvidence({ ...evidence, persistedCopies: invalid }))
        .toEqual([expect.objectContaining({
          source: `module-a/${kind}`,
          remediation: expect.stringMatching(/retention and access-control/),
        })]);
    }
    expect(certifyPersistenceEvidence({ ...evidence, copyProtectionGate: 'G-PERSIST-005' })
      .some((finding) => finding.remediation.includes('G-PERSIST-005'))).toBe(true);
  });

  it('rejects shared authoritative tables and foreign dependency declarations', () => {
    expect(
      certifyPersistenceDeclaration({
        ownerModuleId: 'module-a',
        logicalBoundary: 'schema.module_a',
        migrationOwner: 'module-a',
        runtimeRole: 'module-a',
        crossModuleDependencies: ['module-b.repository'],
        sharedAuthoritativeTables: ['customer_profile'],
        publishedContracts: [],
      }).length,
    ).toBeGreaterThan(0);
  });
});
