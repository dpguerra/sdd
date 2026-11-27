import { DomainError } from '../../../shared/domain/domain-error';

export class CapabilityPortError extends DomainError {
  constructor(message: string) {
    super(message, 'CAPABILITY_PORT_VIOLATION');
  }
}

export interface CapabilityPort {
  readonly id: string;
  readonly ownerInnerLayer: 'domain' | 'application';
  readonly ownerBoundedContextId: string;
  readonly capabilitySemantics: string;
  readonly operationContract: string;
  readonly errorContract: string;
}

export function createCapabilityPort(input: CapabilityPort): CapabilityPort {
  for (const [field, value] of [
    ['id', input.id],
    ['ownerBoundedContextId', input.ownerBoundedContextId],
    ['capabilitySemantics', input.capabilitySemantics],
    ['operationContract', input.operationContract],
    ['errorContract', input.errorContract],
  ] as const) {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new CapabilityPortError(`CapabilityPort.${field} is required.`);
    }
  }
  if (
    input.ownerInnerLayer !== 'domain' &&
    input.ownerInnerLayer !== 'application'
  ) {
    throw new CapabilityPortError(
      'CapabilityPort owner must be domain or application.',
    );
  }
  return Object.freeze({ ...input });
}
