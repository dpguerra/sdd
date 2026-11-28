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
        },
      ],
      copyProtectionGate: 'G-PERSIST-005',
    });
    expect(findings.length).toBeGreaterThan(0);
    expect(findings.map((finding) => finding.remediation).join(' ')).toContain(
      'G-PERSIST-005',
    );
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
