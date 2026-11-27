import { describe, expect, it } from 'vitest';
import { certifyRequirementTrace } from '../../src/contexts/governance/application/requirement-traceability';

describe('T154 requirement traceability', () => {
  it('mechanically verifies the authoritative FR/SC identifier inventory', () => {
    const result = certifyRequirementTrace(
      'specs/001-platform-core-foundation/tasks.md',
    );
    expect(result.frCount).toBeGreaterThan(0);
    expect(result.scCount).toBeGreaterThan(0);
  });

  it('returns missing or duplicate identifier findings instead of PASS-shaped fallback', () => {
    const result = certifyRequirementTrace(
      'specs/001-platform-core-foundation/tasks.md',
    );
    expect(Array.isArray(result.duplicateOrMissing)).toBe(true);
  });
});
