import { ValidationError } from '../../../shared/application/errors/error-hierarchy';
import { requireNonBlank } from '../../../shared/application/validation/request-validation';
import { AuditEvidence, AuditWriter } from './ports/audit-writer';

export interface DelegatedAuditAttribution {
  readonly effectiveTenantId: string;
  readonly parentTenantId: string;
  readonly parentActorId: string;
  readonly delegationGrantId: string;
}

export interface ChildRequestAuditAttribution {
  readonly closedBy: string | null;
  readonly createdTenantId: string | null;
  readonly creationEvidenceReference: string | null;
  readonly governingAuthorityReference: string | null;
  readonly correlationId: string;
  readonly traceId: string;
  readonly version: number;
  readonly classification: string;
  readonly auditReference: string;
}

export interface TenantAuditEvidence extends AuditEvidence {
  readonly actorType: string;
  readonly targetType: string;
  readonly reason: string | null;
  readonly traceId: string;
  readonly delegation: DelegatedAuditAttribution | null;
  readonly childRequest: ChildRequestAuditAttribution | null;
}

export interface AuditReasonSanitizer {
  sanitize(reason: string): Promise<string>;
}

export async function recordTenantAudit(
  input: TenantAuditEvidence,
  writer: AuditWriter<TenantAuditEvidence>,
  reasonSanitizer: AuditReasonSanitizer,
): Promise<void> {
  for (const [field, value] of [
    ['eventId', input.eventId],
    ['actorType', input.actorType],
    ['actorId', input.actorId],
    ['action', input.action],
    ['targetType', input.targetType],
    ['targetId', input.targetId],
    ['occurredAt', input.occurredAt],
    ['correlationId', input.correlationId],
    ['traceId', input.traceId],
  ] as const) {
    requireNonBlank(value, field);
  }
  if (
    !/(?:Z|[+-]\d{2}:\d{2})$/i.test(input.occurredAt) ||
    !Number.isFinite(Date.parse(input.occurredAt))
  ) {
    throw new ValidationError('Invalid audit timestamp.');
  }
  if (!input.scope || typeof input.scope !== 'object') {
    throw new ValidationError('Audit scope must be tenant or platform.');
  }
  if (input.scope.kind === 'tenant') {
    requireNonBlank(input.scope.tenantId, 'tenantId');
  } else if (input.scope.kind !== 'platform') {
    throw new ValidationError('Audit scope must be tenant or platform.');
  }
  if (input.delegation !== null) {
    if (
      typeof input.delegation !== 'object' ||
      input.scope.kind !== 'tenant' ||
      input.delegation.effectiveTenantId !== input.scope.tenantId ||
      input.delegation.parentActorId !== input.actorId ||
      input.delegation.parentTenantId === input.scope.tenantId
    ) {
      throw new ValidationError('Invalid delegated audit attribution.');
    }
    requireNonBlank(input.delegation.parentTenantId, 'parentTenantId');
    requireNonBlank(input.delegation.delegationGrantId, 'delegationGrantId');
  }
  if (input.outcome !== 'accepted' && input.outcome !== 'denied') {
    throw new ValidationError('Invalid audit outcome.');
  }
  if (input.childRequest !== null) {
    if (typeof input.childRequest !== 'object') {
      throw new ValidationError('Invalid child request audit attribution.');
    }
    requireNonBlank(input.childRequest.correlationId, 'child correlationId');
    requireNonBlank(input.childRequest.traceId, 'child traceId');
    requireNonBlank(input.childRequest.classification, 'classification');
    requireNonBlank(input.childRequest.auditReference, 'auditReference');
    if (
      !Number.isInteger(input.childRequest.version) ||
      input.childRequest.version < 1
    ) {
      throw new ValidationError('Invalid child request audit version.');
    }
    for (const [field, value] of [
      ['closedBy', input.childRequest.closedBy],
      ['createdTenantId', input.childRequest.createdTenantId],
      [
        'creationEvidenceReference',
        input.childRequest.creationEvidenceReference,
      ],
      [
        'governingAuthorityReference',
        input.childRequest.governingAuthorityReference,
      ],
    ] as const) {
      if (value !== null) {
        requireNonBlank(value, field);
      }
    }
  }
  if (input.reason !== null && typeof input.reason !== 'string') {
    throw new ValidationError('Invalid audit reason.');
  }
  const delegation =
    input.delegation === null
      ? null
      : Object.freeze({
          effectiveTenantId: input.delegation.effectiveTenantId,
          parentTenantId: input.delegation.parentTenantId,
          parentActorId: input.delegation.parentActorId,
          delegationGrantId: input.delegation.delegationGrantId,
        });
  const childRequest =
    input.childRequest === null
      ? null
      : Object.freeze({
          closedBy: input.childRequest.closedBy,
          createdTenantId: input.childRequest.createdTenantId,
          creationEvidenceReference:
            input.childRequest.creationEvidenceReference,
          governingAuthorityReference:
            input.childRequest.governingAuthorityReference,
          correlationId: input.childRequest.correlationId,
          traceId: input.childRequest.traceId,
          version: input.childRequest.version,
          classification: input.childRequest.classification,
          auditReference: input.childRequest.auditReference,
        });
  const scope =
    input.scope.kind === 'platform'
      ? Object.freeze({ kind: 'platform' as const })
      : Object.freeze({
          kind: 'tenant' as const,
          tenantId: input.scope.tenantId,
        });
  const reasonInput = input.reason;
  const evidence = {
    eventId: input.eventId,
    occurredAt: input.occurredAt,
    actorType: input.actorType,
    actorId: input.actorId,
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId,
    correlationId: input.correlationId,
    traceId: input.traceId,
    scope,
    outcome: input.outcome,
    delegation,
    childRequest,
  };
  const reason =
    reasonInput === null ? null : await reasonSanitizer.sanitize(reasonInput);
  if (reasonInput !== null) {
    requireNonBlank(reason, 'sanitized reason');
  }
  await writer.append(Object.freeze({ ...evidence, reason }));
}
