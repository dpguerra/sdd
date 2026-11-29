import {
  AuthenticationError,
  BusinessRuleError,
  ValidationError,
} from '../../../shared/application/errors/error-hierarchy';
import { IdentityRepository } from './ports/identity-repository';
import { normalizeEmail } from '../domain/user-role';

export interface SignInContext {
  readonly principalId: string;
  readonly tenantId: string;
  readonly sessionId: string;
  readonly now: string;
}

export function createSignInContext(input: SignInContext): SignInContext {
  if (
    !input.principalId.trim() || !input.tenantId.trim() ||
    !input.sessionId.trim() || !Number.isFinite(Date.parse(input.now))
  ) throw new ValidationError('Explicit tenant sign-in context is required.');
  return Object.freeze({ ...input });
}

export interface AuthenticationSessionStore {
  create(input: {
    readonly sessionId: string;
    readonly userId: string;
    readonly tenantId: string;
    readonly passwordHash: string;
    readonly issuedAt: number;
    readonly idempotencyKey: string;
    readonly fingerprint: string;
    readonly correlationId?: string;
  }): Promise<
    | { readonly outcome: 'created'; readonly sessionId: string; readonly issuedAt: number; readonly roles: readonly string[] }
    | { readonly outcome: 'invalid_credentials' }
    | { readonly outcome: 'idempotency_conflict' }
  >;
}

export interface TenantTokenIssuerPort {
  issue(input: {
    readonly userId: string;
    readonly tenantId: string;
    readonly sessionId: string;
    readonly issuedAt: number;
    readonly roles: readonly string[];
    readonly generation?: number;
  }): { readonly accessToken: string; readonly refreshToken: string };
}

export async function authenticateUser(
  input: {
    readonly tenantId: string;
    readonly email: string;
    readonly password: string;
    readonly sessionId: string;
    readonly idempotencyKey: string;
    readonly fingerprint: string;
    readonly correlationId?: string;
  },
  dependencies: {
    readonly tenantIsActive: (tenantId: string) => Promise<boolean>;
    readonly repository: IdentityRepository;
    readonly sessions: AuthenticationSessionStore;
    readonly verifyPassword: (password: string, hash: string) => Promise<boolean>;
    readonly tokens: TenantTokenIssuerPort;
    readonly clock: { now(): Date };
  },
): Promise<{
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly userId: string;
  readonly roles: readonly string[];
  readonly issuedAt: number;
}> {
  if (!input.tenantId.trim() || !(await dependencies.tenantIsActive(input.tenantId))) {
    throw new AuthenticationError('Sign-in credentials are invalid.');
  }
  const user = await dependencies.repository.findTenantUser(input.tenantId, normalizeEmail(input.email));
  if (
    user === null || user.status !== 'active' ||
    !(await dependencies.verifyPassword(input.password, user.passwordHash))
  ) throw new AuthenticationError('Sign-in credentials are invalid.');
  const session = await dependencies.sessions.create({
    sessionId: input.sessionId,
    userId: user.id,
    tenantId: input.tenantId,
    passwordHash: user.passwordHash,
    issuedAt: Math.floor(dependencies.clock.now().getTime() / 1000),
    idempotencyKey: input.idempotencyKey,
    fingerprint: input.fingerprint,
    ...(input.correlationId === undefined ? {} : { correlationId: input.correlationId }),
  });
  if (session.outcome === 'invalid_credentials') {
    throw new AuthenticationError('Sign-in credentials are invalid.');
  }
  if (session.outcome === 'idempotency_conflict') {
    throw new BusinessRuleError('Idempotency key was reused.', 'IDEMPOTENCY_CONFLICT');
  }
  return {
    ...dependencies.tokens.issue({
      userId: user.id, tenantId: input.tenantId, sessionId: session.sessionId,
      issuedAt: session.issuedAt, roles: session.roles,
    }),
    userId: user.id,
    roles: session.roles,
    issuedAt: session.issuedAt,
  };
}
