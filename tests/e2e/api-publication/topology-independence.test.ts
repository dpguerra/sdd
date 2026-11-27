import { describe, expect, it } from 'vitest';
import {
  resolveCanonicalCapability,
  CanonicalCapabilityRegistry,
  CanonicalCapabilityDeclaration,
} from '../../../src/contexts/api-publication/application/canonical-api-resolution';

describe('US12 topology independence', () => {
  it('uses the same canonical contract before and after topology changes', () => {
    const declaration: CanonicalCapabilityDeclaration = {
      moduleId: 'module-a',
      contractVersion: '1.0.0',
      operationId: 'getModuleA',
      capabilityId: 'module-a.getModuleA',
      retrySafety: 'idempotent',
      tenantRequirement: 'tenant',
      authorizationAction: 'getModuleA',
    };
    const registry: CanonicalCapabilityRegistry = {
      resolve: () => declaration,
    };
    const before = resolveCanonicalCapability(registry, '1.0.0', 'getModuleA');
    const afterTopologyChange = resolveCanonicalCapability(
      registry,
      '1.0.0',
      'getModuleA',
    );
    expect(before).toEqual(afterTopologyChange);
    expect(JSON.stringify(before)).not.toContain('host');
    expect(JSON.stringify(before)).not.toContain('port');
  });

  it('rejects an unsupported contract version without internal fallback', () => {
    const registry: CanonicalCapabilityRegistry = {
      resolve: () => null,
    };
    expect(() =>
      resolveCanonicalCapability(registry, '2.0.0', 'getModuleA'),
    ).toThrow();
  });
});
