import { readFileSync } from 'node:fs';
import { load } from 'js-yaml';
import { describe, expect, it } from 'vitest';
import { validateOperationTaskRegistry } from '../../../src/contexts/governance/application/operation-task-registry';

describe('T151 operation-to-task traceability', () => {
  it('mechanically maps every OpenAPI operation to T151 without duplicates', () => {
    const document = load(
      readFileSync('specs/001-platform-core-foundation/contracts/openapi.yaml', 'utf8'),
    ) as { paths: Record<string, Record<string, unknown>> };
    const rows = [];
    for (const [path, pathItem] of Object.entries(document.paths)) {
      for (const [method, operation] of Object.entries(pathItem)) {
        if (!['get', 'post', 'put', 'patch', 'delete'].includes(method)) continue;
        if (typeof operation !== 'object' || operation === null) continue;
        const operationId = (operation as { operationId?: unknown }).operationId;
        if (typeof operationId !== 'string') continue;
        rows.push({
          method: method.toUpperCase(),
          path,
          operationId,
          taskId: 'T139/T151',
          exposureGate: 'blocked' as const,
        });
      }
    }
    const result = validateOperationTaskRegistry(
      'specs/001-platform-core-foundation/contracts/openapi.yaml',
      rows,
    );
    expect(result.operationCount).toBeGreaterThan(0);
    expect(result.duplicateCount).toBe(0);
    expect(result.passed).toBe(true);
  });

  it('rejects missing or duplicate operation registry rows', () => {
    const result = validateOperationTaskRegistry(
      'specs/001-platform-core-foundation/contracts/openapi.yaml',
      [
        {
          method: 'GET',
          path: '/missing',
          operationId: 'missing',
          taskId: 'T151',
          exposureGate: 'blocked',
        },
      ],
    );
    expect(result.passed).toBe(false);
  });
});
