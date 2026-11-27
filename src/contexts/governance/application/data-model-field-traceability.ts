import { readFileSync } from 'node:fs';
import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

export interface DataModelTraceResult {
  readonly file: string;
  readonly constrainedFields: number;
  readonly unresolvedCitations: readonly string[];
  readonly passed: boolean;
}

export function certifyDataModelTrace(
  dataModelPath: string,
  taskTextPath: string,
): DataModelTraceResult {
  const dataModel = readFileSync(dataModelPath, 'utf8');
  const tasks = readFileSync(taskTextPath, 'utf8');
  const entityFieldMatches =
    dataModel.match(/[A-Z][A-Za-z]+\.[a-z][A-Za-z0-9_]*/g) ?? [];
  const unresolved = Object.freeze(
    entityFieldMatches
      .filter((citation) => !tasks.includes(citation))
      .slice(0, 50),
  );
  if (!dataModel.trim()) {
    throw new ValidationError('Data model is empty.');
  }
  return Object.freeze({
    file: dataModelPath,
    constrainedFields: entityFieldMatches.length,
    unresolvedCitations: unresolved,
    passed: unresolved.length === 0,
  });
}
