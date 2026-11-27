import {
  AuthorizationError,
  BusinessRuleError,
  ValidationError,
} from './errors/error-hierarchy';
import {
  AuthorizationPort,
  RequestContext,
  requireAuthorization,
  snapshotRequestContext,
} from './security/request-context';
import { requireNonBlank } from './validation/request-validation';

export interface IdempotencyRecord {
  readonly tenantId: string | null;
  readonly principalId: string;
  readonly operation: string;
  readonly idempotencyKey: string;
  readonly requestFingerprint: string;
  readonly status: 'in_progress' | 'completed';
  readonly outcome: unknown;
}

export interface IdempotencyRepository {
  find(record: {
    readonly tenantId: string | null;
    readonly principalId: string;
    readonly operation: string;
    readonly idempotencyKey: string;
  }): Promise<IdempotencyRecord | null>;
  save(record: IdempotencyRecord): Promise<void>;
}

export interface CanonicalInvocationInput<T> {
  readonly context: RequestContext;
  readonly operation: string;
  readonly payload: T;
  readonly retrySafety: 'idempotent' | 'requires-key' | 'unsafe';
  readonly idempotencyKey?: string;
  readonly preconditionVersion?: string;
  readonly acceptedPrecondition?: string;
  readonly actionContext?: Readonly<Record<string, unknown>>;
}

function validatePayload(value: unknown): void {
  if (value === null) return;
  if (typeof value !== 'object') return;
  if (Array.isArray(value)) {
    throw new ValidationError('Capability payload must be a plain object.');
  }
  if (
    Object.getPrototypeOf(value) !== Object.prototype &&
    Object.getPrototypeOf(value) !== null
  ) {
    throw new ValidationError('Capability payload must be plain.');
  }
  const seen = new WeakSet<object>();
  function check(current: unknown): void {
    if (typeof current === 'string') {
      if (/<!?script|javascript:|on(?:click|load)\s*=|<[^>]+>/i.test(current)) {
        throw new ValidationError('Capability payload contains unsafe input.');
      }
      return;
    }
    if (typeof current !== 'object' || current === null) return;
    if (seen.has(current)) {
      throw new ValidationError('Capability payload cannot be cyclic.');
    }
    seen.add(current);
    if (Array.isArray(current)) {
      for (const item of current) check(item);
    } else {
      for (const item of Object.values(current as Record<string, unknown>)) {
        check(item);
      }
    }
  }
  check(value);
}

function canonicalFingerprint(value: unknown): string {
  if (value === undefined) return 'null';
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalFingerprint).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalFingerprint(record[key])}`)
    .join(',')}}`;
}

const invocationLocks = new WeakMap<
  IdempotencyRepository,
  Map<string, Promise<void>>
>();

async function withInvocationLock<T>(
  repository: IdempotencyRepository,
  identity: string,
  work: () => Promise<T>,
): Promise<T> {
  let locks = invocationLocks.get(repository);
  if (locks === undefined) {
    locks = new Map();
    invocationLocks.set(repository, locks);
  }
  const previous = locks.get(identity) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  locks.set(identity, current);
  await previous;
  try {
    return await work();
  } finally {
    release();
    if (locks?.get(identity) === current) {
      locks.delete(identity);
    }
  }
}

export class InMemoryIdempotencyRepository implements IdempotencyRepository {
  private readonly records = new Map<string, IdempotencyRecord>();

  private identity(record: {
    readonly tenantId: string | null;
    readonly principalId: string;
    readonly operation: string;
    readonly idempotencyKey: string;
  }): string {
    return JSON.stringify([
      record.tenantId,
      record.principalId,
      record.operation,
      record.idempotencyKey,
    ]);
  }

  async find(record: {
    readonly tenantId: string | null;
    readonly principalId: string;
    readonly operation: string;
    readonly idempotencyKey: string;
  }): Promise<IdempotencyRecord | null> {
    return this.records.get(this.identity(record)) ?? null;
  }

  async save(record: IdempotencyRecord): Promise<void> {
    this.records.set(this.identity(record), record);
  }
}

export async function invokeCanonicalCapability<T, R>(
  input: CanonicalInvocationInput<T>,
  authorization: AuthorizationPort,
  idempotency: IdempotencyRepository,
  execute: (input: CanonicalInvocationInput<T>) => Promise<R>,
): Promise<
  | { readonly outcome: 'executed'; readonly value: R }
  | { readonly outcome: 'replay'; readonly value: R }
> {
  const context = snapshotRequestContext(input.context);
  validatePayload(input.payload);
  await requireAuthorization(authorization, context, input.operation);
  if (context.scope.kind === 'tenant' && !context.scope.tenantId.trim()) {
    throw new AuthorizationError('Tenant scope is required.');
  }
  if (input.retrySafety === 'unsafe') {
    throw new BusinessRuleError(
      'Unsafe retry requires an explicit naturally idempotent contract.',
      'UNSAFE_RETRY',
    );
  }
  if (
    input.retrySafety === 'requires-key' &&
    (input.idempotencyKey === undefined ||
      input.idempotencyKey.trim().length === 0)
  ) {
    throw new ValidationError(
      'Idempotency key is required for this operation.',
    );
  }
  if (
    input.preconditionVersion !== undefined &&
    input.acceptedPrecondition !== input.preconditionVersion
  ) {
    throw new BusinessRuleError(
      'The resource precondition is stale.',
      'STALE_PRECONDITION',
    );
  }

  if (input.idempotencyKey === undefined) {
    return {
      outcome: 'executed',
      value: await execute(input),
    };
  }
  const tenantId =
    context.scope.kind === 'tenant' ? context.scope.tenantId : null;
  const key = requireNonBlank(input.idempotencyKey, 'idempotencyKey');
  const fingerprint = canonicalFingerprint({
    operation: input.operation,
    payload: input.payload,
    preconditionVersion: input.preconditionVersion ?? null,
  });
  const identity = {
    tenantId,
    principalId: context.principal.principalId,
    operation: input.operation,
    idempotencyKey: key,
  };
  const identityKey = canonicalFingerprint(identity);
  return withInvocationLock(idempotency, identityKey, async () => {
    const existing = await idempotency.find(identity);
    if (existing !== null) {
      if (existing.requestFingerprint !== fingerprint) {
        throw new BusinessRuleError(
          'Idempotency key was reused with a different request.',
          'IDEMPOTENCY_KEY_REUSED',
        );
      }
      if (existing.status !== 'completed') {
        throw new BusinessRuleError(
          'The operation is still in progress.',
          'OPERATION_IN_PROGRESS',
        );
      }
      return {
        outcome: 'replay' as const,
        value: existing.outcome as R,
      };
    }
    await idempotency.save({
      ...identity,
      requestFingerprint: fingerprint,
      status: 'in_progress',
      outcome: null,
    });
    const value = await execute(input);
    await idempotency.save({
      ...identity,
      requestFingerprint: fingerprint,
      status: 'completed',
      outcome: value,
    });
    return { outcome: 'executed' as const, value };
  });
}
