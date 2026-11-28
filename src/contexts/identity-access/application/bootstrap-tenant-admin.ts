import {
  AuthorizationError,
  BusinessRuleError,
  InfrastructureError,
  ValidationError,
} from '../../../shared/application/errors/error-hierarchy';
import {
  AuthorizationPort,
  RequestContext,
  requireAuthorization,
  snapshotRequestContext,
} from '../../../shared/application/security/request-context';
import { requireNonBlank } from '../../../shared/application/validation/request-validation';
import {
  requireActiveSession,
  SessionStatusPort,
} from './ports/session-status';

export interface InitialAdminCommit {
  readonly correlationId: string;
  readonly idempotency?: {
    readonly key: string;
    readonly fingerprint: string;
  };
  readonly user: {
    readonly id: string;
    readonly tenantId: string;
    readonly email: string;
    readonly passwordHash: string;
    readonly displayName: string;
    readonly status: 'active';
    readonly createdAt: string;
    readonly updatedAt: string;
    readonly lastLoginAt: null;
    readonly deactivatedAt: null;
  };
  readonly assignment: {
    readonly userId: string;
    readonly roleId: string;
    readonly tenantId: string;
    readonly assignedAt: string;
    readonly assignedBy: string;
  };
}

export type BootstrapCommitResult =
  | { readonly outcome: 'created' }
  | {
      readonly outcome: 'replayed';
      readonly user: Omit<InitialAdminCommit['user'], 'passwordHash'>;
    }
  | {
      readonly outcome:
        | 'already_bootstrapped'
        | 'administrator_exists'
        | 'email_conflict'
        | 'idempotency_conflict'
        | 'tenant_not_found';
    };

export interface InitialAdminBootstrapPort {
  /**
   * Atomically create the user and role once; losers have no conflicting effect.
   * Deny if bootstrap completed or an admin exists; non-admin users do not prevent it.
   */
  tryBootstrap(commit: InitialAdminCommit): Promise<BootstrapCommitResult>;
}

export interface InitialAdminBootstrapEffects {
  recordBootstrap(commit: InitialAdminCommit): Promise<void>;
}

export interface BootstrapInput {
  readonly tenantId: string;
  readonly email: string;
  readonly password: string;
  readonly displayName: string;
}

export interface BootstrapDependencies {
  readonly sessions: SessionStatusPort;
  readonly authorization: AuthorizationPort;
  readonly inputValidator: {
    /** Validate without recording the supplied password. */
    validate(input: BootstrapInput): Promise<void>;
  };
  readonly passwordHasher: {
    /** Use bcrypt or an equivalent one-way password hash. */
    hash(password: string): Promise<string>;
  };
  readonly identity: { newUserId(): string };
  readonly clock: { now(): string };
  readonly roles: { tenantAdminRoleId(tenantId: string): Promise<string> };
  readonly repository: InitialAdminBootstrapPort;
  readonly idempotency?: InitialAdminCommit['idempotency'];
}

export async function bootstrapTenantAdmin(
  context: RequestContext,
  input: BootstrapInput,
  dependencies: BootstrapDependencies,
): Promise<Omit<InitialAdminCommit['user'], 'passwordHash'>> {
  const authority = snapshotRequestContext(context);
  if (authority.scope.kind !== 'platform') {
    throw new AuthorizationError(
      'Initial bootstrap requires platform authority.',
    );
  }
  await requireAuthorization(
    dependencies.authorization,
    authority,
    'bootstrapTenantAdministrator',
  );
  await requireActiveSession(
    dependencies.sessions,
    authority.principal.sessionId,
    authority.principal.principalId,
  );

  if (
    typeof input !== 'object' ||
    input === null ||
    Array.isArray(input) ||
    (Object.getPrototypeOf(input) !== Object.prototype &&
      Object.getPrototypeOf(input) !== null) ||
    !Object.hasOwn(input, 'tenantId') ||
    !Object.hasOwn(input, 'email') ||
    !Object.hasOwn(input, 'password') ||
    !Object.hasOwn(input, 'displayName') ||
    Reflect.ownKeys(input).some(
      (key) =>
        key !== 'tenantId' &&
        key !== 'email' &&
        key !== 'password' &&
        key !== 'displayName',
    )
  ) {
    throw new ValidationError('Invalid initial administrator input.');
  }
  const request = Object.freeze({
    tenantId: input.tenantId,
    email: input.email,
    password: input.password,
    displayName: input.displayName,
  });
  await dependencies.inputValidator.validate(request);
  const tenantId = requireNonBlank(request.tenantId, 'tenantId');
  const email = requireNonBlank(request.email, 'email');
  const displayName = requireNonBlank(request.displayName, 'displayName');
  if (displayName.length > 200 || typeof request.password !== 'string') {
    throw new BusinessRuleError('Invalid initial administrator input.');
  }
  const passwordHash = requireNonBlank(
    await dependencies.passwordHasher.hash(request.password),
    'passwordHash',
  );
  const userId = requireNonBlank(dependencies.identity.newUserId(), 'userId');
  const timestamp = requireNonBlank(dependencies.clock.now(), 'timestamp');
  if (
    !/(?:Z|[+-]\d{2}:\d{2})$/i.test(timestamp) ||
    !Number.isFinite(Date.parse(timestamp))
  ) {
    throw new InfrastructureError(
      'Bootstrap clock returned an invalid timestamp.',
    );
  }
  const roleId = requireNonBlank(
    await dependencies.roles.tenantAdminRoleId(tenantId),
    'roleId',
  );
  const user = {
    id: userId,
    tenantId,
    email,
    passwordHash,
    displayName,
    status: 'active' as const,
    createdAt: timestamp,
    updatedAt: timestamp,
    lastLoginAt: null,
    deactivatedAt: null,
  };
  const result = await dependencies.repository.tryBootstrap({
    correlationId: authority.correlationId,
    ...(dependencies.idempotency === undefined ? {} : { idempotency: dependencies.idempotency }),
    user,
    assignment: {
      userId,
      roleId,
      tenantId,
      assignedAt: timestamp,
      assignedBy: authority.principal.principalId,
    },
  });
  switch (result?.outcome) {
    case 'replayed':
      return result.user;
    case 'created':
      return {
        id: user.id,
        tenantId: user.tenantId,
        email: user.email,
        displayName: user.displayName,
        status: user.status,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        lastLoginAt: user.lastLoginAt,
        deactivatedAt: user.deactivatedAt,
      };
    case 'already_bootstrapped':
    case 'administrator_exists':
    case 'email_conflict':
    case 'idempotency_conflict':
    case 'tenant_not_found':
      throw new BusinessRuleError(
        'Initial tenant administrator bootstrap was not permitted.',
        result.outcome.toUpperCase(),
      );
    default:
      throw new InfrastructureError(
        'Bootstrap repository returned an invalid result.',
      );
  }
}
