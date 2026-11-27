import { readFileSync } from 'node:fs';
import { load } from 'js-yaml';
import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

export interface OperationRegistryRow {
  readonly method: string;
  readonly path: string;
  readonly operationId: string;
  readonly taskId: string;
  readonly exposureGate: 'allowed' | 'blocked';
}

export function validateOperationTaskRegistry(
  openApiPath: string,
  registryRows: readonly OperationRegistryRow[],
): { readonly operationCount: number; readonly duplicateCount: number; readonly passed: boolean } {
  const document = load(readFileSync(openApiPath, 'utf8')) as {
    readonly paths?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  };
  if (!document.paths) throw new ValidationError('OpenAPI paths are missing.');
  const operations: { method: string; path: string; operationId: string }[] = [];
  for (const [path, pathItem] of Object.entries(document.paths)) {
    for (const [method, operation] of Object.entries(pathItem)) {
      if (!['get', 'post', 'put', 'patch', 'delete'].includes(method)) continue;
      if (typeof operation !== 'object' || operation === null) continue;
      const operationId = (operation as { operationId?: unknown }).operationId;
      if (typeof operationId !== 'string') continue;
      operations.push({ method: method.toUpperCase(), path, operationId });
    }
  }
  const expected = new Set(operations.map((item) => `${item.method}:${item.path}:${item.operationId}`));
  const registry = new Set(registryRows.map((row) => `${row.method}:${row.path}:${row.operationId}`));
  const duplicateCount =
    registryRows.length -
    new Set(registryRows.map((row) => `${row.method}:${row.path}:${row.operationId}`)).size;
  const passed =
    duplicateCount === 0 &&
    expected.size === registry.size &&
    [...expected].every((key) => registry.has(key));
  return Object.freeze({
    operationCount: operations.length,
    duplicateCount,
    passed,
  });
}
