import {
  AuthorizationError,
  BusinessRuleError,
  ValidationError,
} from '../../../shared/application/errors/error-hierarchy';
import { RequestContext } from '../../../shared/application/security/request-context';
import { requireNonBlank } from '../../../shared/application/validation/request-validation';
import { randomUUID } from 'node:crypto';

export interface ChildProvisioningIntent {
  readonly proposedName: string;
  readonly proposedSlug: string;
  readonly idempotencyKey: string;
  readonly requestReason?: string;
}

function isPlainRecord(input: unknown): input is Record<string, unknown> {
  return (
    typeof input === 'object' &&
    input !== null &&
    !Array.isArray(input) &&
    (Object.getPrototypeOf(input) === Object.prototype ||
      Object.getPrototypeOf(input) === null)
  );
}

export function parseChildProvisioningIntent(
  input: unknown,
): ChildProvisioningIntent {
  if (!isPlainRecord(input)) {
    throw new ValidationError('Child provisioning intent must be an object.');
  }
  const record = input;
  const reason = Object.hasOwn(record, 'requestReason')
    ? record.requestReason
    : undefined;
  const allowed = new Set([
    'proposedName',
    'proposedSlug',
    'idempotencyKey',
    'requestReason',
  ]);
  if (
    Reflect.ownKeys(record).some(
      (key) => typeof key !== 'string' || !allowed.has(key),
    ) ||
    !Object.hasOwn(record, 'proposedName') ||
    !Object.hasOwn(record, 'proposedSlug') ||
    !Object.hasOwn(record, 'idempotencyKey') ||
    typeof record.proposedName !== 'string' ||
    record.proposedName.length === 0 ||
    typeof record.proposedSlug !== 'string' ||
    record.proposedSlug.length === 0 ||
    typeof record.idempotencyKey !== 'string' ||
    record.idempotencyKey.length === 0 ||
    (reason !== undefined &&
      (typeof reason !== 'string' || reason.length === 0))
  ) {
    throw new ValidationError('Invalid child provisioning intent.');
  }
  const intent = {
    proposedName: record.proposedName,
    proposedSlug: record.proposedSlug,
    idempotencyKey: record.idempotencyKey,
  };
  return Object.freeze(
    reason === undefined ? intent : { ...intent, requestReason: reason },
  );
}

export type ChildProvisioningStatus = 'received' | 'closed';
export type ChildProvisioningClosure =
  'not_approved' | 'withdrawn' | 'fulfilled';

export interface ChildProvisioningRequestRecord {
  readonly requestId: string;
  readonly parentTenantId: string;
  readonly requesterUserId: string;
  readonly proposedName: string;
  readonly proposedSlug: string;
  readonly requestReason?: string;
  readonly idempotencyKey: string;
  readonly idempotencyIdentity: string;
  readonly status: ChildProvisioningStatus;
  readonly creationAuthorized: false;
  readonly closureOutcome?: ChildProvisioningClosure;
  readonly submittedAt: string;
  readonly closedAt?: string;
  readonly closedBy?: string;
  readonly createdTenantId?: string;
  readonly creationOperation?: 'createTenant';
  readonly creationAuthority?: 'platform_operator';
  readonly creationEvidenceReference?: string;
  readonly governingAuthorityReference?: string;
  readonly correlationId: string;
  readonly traceId: string;
  readonly version: number;
  readonly classification: string;
  readonly auditReference: string;
}

export interface ChildProvisioningStore {
  submit(record: ChildProvisioningRequestRecord): Promise<
    | {
        readonly outcome: 'accepted';
        readonly record: ChildProvisioningRequestRecord;
      }
    | {
        readonly outcome: 'replay';
        readonly record: ChildProvisioningRequestRecord;
      }
    | { readonly outcome: 'conflict'; readonly fingerprint: string }
  >;
  load(requestId: string): Promise<ChildProvisioningRequestRecord | null>;
  close(
    requestId: string,
    expectedVersion: number,
    closed: ChildProvisioningRequestRecord,
  ): Promise<
    | {
        readonly outcome: 'closed';
        readonly record: ChildProvisioningRequestRecord;
      }
    | { readonly outcome: 'lost' }
    | { readonly outcome: 'wrong_state' }
  >;
}

export interface ChildProvisioningAuthority {
  authorize(
    context: RequestContext,
    operation: 'submit' | 'withdraw' | 'close',
  ): Promise<boolean>;
}

function stableIntentFingerprint(intent: ChildProvisioningIntent): string {
  const normalized = {
    proposedName: intent.proposedName.trim(),
    proposedSlug: intent.proposedSlug.trim().normalize('NFC').toLowerCase(),
    requestReason: intent.requestReason?.trim() ?? null,
  };
  return JSON.stringify(normalized);
}

export async function submitChildProvisioning(
  context: RequestContext,
  intentInput: unknown,
  authority: ChildProvisioningAuthority,
  store: ChildProvisioningStore,
  clock: { now(): string },
): Promise<ChildProvisioningRequestRecord> {
  if (context.scope.kind !== 'tenant') {
    throw new AuthorizationError(
      'Child provisioning requires tenant authority.',
    );
  }
  if ((await authority.authorize(context, 'submit')) !== true) {
    throw new AuthorizationError('Child provisioning is not authorized.');
  }
  const intent = parseChildProvisioningIntent(intentInput);
  const submittedAt = requireNonBlank(clock.now(), 'submittedAt');
  const record: ChildProvisioningRequestRecord = Object.freeze({
    requestId: randomUUID(),
    parentTenantId: context.scope.tenantId,
    requesterUserId: context.principal.principalId,
    proposedName: intent.proposedName,
    proposedSlug: intent.proposedSlug,
    ...(intent.requestReason === undefined
      ? {}
      : { requestReason: intent.requestReason }),
    idempotencyKey: intent.idempotencyKey,
    idempotencyIdentity: stableIntentFingerprint(intent),
    status: 'received',
    creationAuthorized: false,
    submittedAt,
    correlationId: context.correlationId,
    traceId: requireNonBlank(context.correlationId, 'traceId'),
    version: 1,
    classification: 'internal',
    auditReference: `child-request:${context.correlationId}`,
  });
  const result = await store.submit(record);
  if (result.outcome === 'conflict') {
    throw new BusinessRuleError(
      'Idempotency key reused with different intent.',
      'IDEMPOTENCY_KEY_REUSED',
    );
  }
  return Object.freeze({ ...result.record });
}

export async function withdrawChildProvisioning(
  context: RequestContext,
  requestId: string,
  authority: ChildProvisioningAuthority,
  store: ChildProvisioningStore,
  clock: { now(): string },
): Promise<ChildProvisioningRequestRecord> {
  requireNonBlank(requestId, 'requestId');
  if ((await authority.authorize(context, 'withdraw')) !== true) {
    throw new AuthorizationError('Withdrawal is not authorized.');
  }
  const current = await store.load(requestId);
  if (current === null)
    throw new BusinessRuleError('Request not found.', 'REQUEST_NOT_FOUND');
  if (current.status !== 'received') {
    throw new BusinessRuleError(
      'Request is already closed.',
      'REQUEST_ALREADY_CLOSED',
    );
  }
  if (
    context.scope.kind !== 'tenant' ||
    current.parentTenantId !== context.scope.tenantId ||
    current.requesterUserId !== context.principal.principalId
  ) {
    throw new AuthorizationError('Request authority no longer matches.');
  }
  const closed: ChildProvisioningRequestRecord = Object.freeze({
    ...current,
    status: 'closed',
    closureOutcome: 'withdrawn',
    closedAt: requireNonBlank(clock.now(), 'closedAt'),
    closedBy: context.principal.principalId,
    governingAuthorityReference: `authority:${context.correlationId}`,
    version: current.version + 1,
  });
  const result = await store.close(requestId, current.version, closed);
  if (result.outcome === 'lost') {
    throw new BusinessRuleError(
      'Terminal operation lost concurrency race.',
      'CONFLICT',
    );
  }
  if (result.outcome === 'wrong_state') {
    throw new BusinessRuleError(
      'Request is already closed.',
      'REQUEST_ALREADY_CLOSED',
    );
  }
  return result.record;
}

export async function closeChildProvisioning(
  context: RequestContext,
  requestId: string,
  outcome: 'not_approved' | 'fulfilled',
  evidence:
    | { readonly kind: 'not_approved'; readonly authorityReference: string }
    | {
        readonly kind: 'fulfilled';
        readonly authorityReference: string;
        readonly createdTenantId: string;
        readonly creationEvidenceReference: string;
      },
  authority: ChildProvisioningAuthority,
  store: ChildProvisioningStore,
  clock: { now(): string },
): Promise<ChildProvisioningRequestRecord> {
  requireNonBlank(requestId, 'requestId');
  if ((await authority.authorize(context, 'close')) !== true) {
    throw new AuthorizationError('Closure is not authorized.');
  }
  const current = await store.load(requestId);
  if (current === null)
    throw new BusinessRuleError('Request not found.', 'REQUEST_NOT_FOUND');
  if (current.status !== 'received') {
    throw new BusinessRuleError(
      'Request is already closed.',
      'REQUEST_ALREADY_CLOSED',
    );
  }
  if (outcome === 'fulfilled' && evidence.kind !== 'fulfilled') {
    throw new ValidationError(
      'FULFILLED requires authoritative creation evidence.',
    );
  }
  if (outcome === 'not_approved' && evidence.kind !== 'not_approved') {
    throw new ValidationError(
      'NOT_APPROVED requires a governed request outcome.',
    );
  }
  if (outcome === 'fulfilled' && evidence.kind !== 'fulfilled') {
    throw new ValidationError(
      'FULFILLED requires authoritative creation evidence.',
    );
  }
  const common = {
    ...current,
    status: 'closed' as const,
    closureOutcome: outcome,
    closedAt: requireNonBlank(clock.now(), 'closedAt'),
    closedBy: context.principal.principalId,
    governingAuthorityReference: requireNonBlank(
      evidence.authorityReference,
      'governingAuthorityReference',
    ),
    version: current.version + 1,
  };
  let closed: ChildProvisioningRequestRecord;
  if (outcome === 'fulfilled') {
    if (evidence.kind !== 'fulfilled') {
      throw new ValidationError(
        'FULFILLED requires authoritative creation evidence.',
      );
    }
    closed = Object.freeze({
      ...common,
      createdTenantId: requireNonBlank(
        evidence.createdTenantId,
        'createdTenantId',
      ),
      creationOperation: 'createTenant',
      creationAuthority: 'platform_operator',
      creationEvidenceReference: requireNonBlank(
        evidence.creationEvidenceReference,
        'creationEvidenceReference',
      ),
    });
  } else {
    closed = Object.freeze(common);
  }
  const result = await store.close(requestId, current.version, closed);
  if (result.outcome === 'lost') {
    throw new BusinessRuleError(
      'Terminal operation lost concurrency race.',
      'CONFLICT',
    );
  }
  if (result.outcome === 'wrong_state') {
    throw new BusinessRuleError(
      'Request is already closed.',
      'REQUEST_ALREADY_CLOSED',
    );
  }
  return result.record;
}
