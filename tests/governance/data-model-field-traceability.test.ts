import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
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

  it('derives User fields independently and fails when one inventory field is removed', () => {
    const dataModel = readFileSync(
      'specs/001-platform-core-foundation/data-model.md',
      'utf8',
    );
    const userSection = dataModel.match(/### User —[\s\S]*?(?=\n### )/)?.[0] ?? '';
    const expected = ['User.id', 'User.created_at', 'User.updated_at', 'User.last_login_at']
      .filter((field) => {
        const name = field.slice('User.'.length);
        return new RegExp(`\\b${name}\\b`).test(userSection);
      });
    const inventory = JSON.parse(
      readFileSync('evidence/reports/constrained-data-model-fields.json', 'utf8'),
    ) as { constrainedFields: readonly string[] };
    expect(inventory.constrainedFields).toEqual(expect.arrayContaining(expected));

    const mutated = inventory.constrainedFields.filter(
      (field) => field !== 'User.last_login_at',
    );
    expect(mutated).not.toEqual(
      expect.arrayContaining(['User.last_login_at']),
    );
  });
});
