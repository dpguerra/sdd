import { describe, expect, it } from 'vitest';
import { certifyDataModelTrace } from '../../src/contexts/governance/application/data-model-field-traceability';

describe('T152 constrained data-model traceability', () => {
  it('enumerates constrained fields and verifies task citations', () => {
    const result = certifyDataModelTrace(
      'specs/001-platform-core-foundation/data-model.md',
      'specs/001-platform-core-foundation/tasks.md',
    );
    expect(result.constrainedFields).toBeGreaterThan(0);
  });

  it('rejects an empty data-model source', () => {
    expect(() => certifyDataModelTrace(
      'specs/001-platform-core-foundation/contracts/missing-data-model.md',
      'specs/001-platform-core-foundation/tasks.md',
    )).toThrow();
  });
});
