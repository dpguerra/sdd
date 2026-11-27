import { DomainError } from '../../../shared/domain/domain-error';

export class DataOwnershipError extends DomainError {
  constructor(message: string) {
    super(message, 'DATA_OWNERSHIP_VIOLATION');
  }
}

export interface DataOwnerDeclaration {
  readonly moduleId: string;
  readonly owner: 'authoritative' | 'derived';
  readonly logicalBoundary: string;
  readonly sourceModuleId: string | null;
  readonly tenantScoped: boolean;
}

export function declareDataOwner(
  input: DataOwnerDeclaration,
): DataOwnerDeclaration {
  if (
    !input.moduleId.trim() ||
    !input.logicalBoundary.trim() ||
    (input.owner === 'derived' && input.sourceModuleId === null)
  ) {
    throw new DataOwnershipError(
      'Data ownership, logical boundary, and derived source must be explicit.',
    );
  }
  if (input.owner === 'authoritative' && input.sourceModuleId !== null) {
    throw new DataOwnershipError(
      'Authoritative state cannot declare another module as its source.',
    );
  }
  return Object.freeze({ ...input });
}
