import { describe, expect, it } from 'vitest';
import { presentDataSovereigntyCertification } from '../../../src/contexts/governance/presentation/data-sovereignty-certification';

describe('Phase 11 secret-free certification presentation', () => {
  it('blocks availability and exposes attributable findings without secrets', () => {
    const presentation = presentDataSovereigntyCertification('module-a', [
      {
        boundary: 'private-persistence',
        source: 'schema.module_a',
        remediation: 'Remove cross-module SQL',
      },
    ]);
    expect(presentation).toMatchObject({
      moduleId: 'module-a',
      certified: false,
      available: false,
    });
    expect(JSON.stringify(presentation)).not.toContain('password');
  });

  it('allows only a clean finding-free declaration', () => {
    expect(presentDataSovereigntyCertification('module-a', []).available).toBe(
      true,
    );
  });
});
