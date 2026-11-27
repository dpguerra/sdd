import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import {
  AuthenticationError,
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
    !input.principalId.trim() ||
    !input.tenantId.trim() ||
    !input.sessionId.trim() ||
    !Number.isFinite(Date.parse(input.now))
  ) {
    throw new ValidationError('Explicit tenant sign-in context is required.');
  }
  return Object.freeze({ ...input });
}

export interface AuthenticationSessionStore {
  create(input: {
    readonly sessionId: string;
    readonly userId: string;
    readonly tenantId: string;
    readonly status: 'active';
  }): Promise<void>;
  getStatus(
    sessionId: string,
  ): Promise<
    | { readonly status: 'active'; readonly principalId: string }
    | { readonly status: 'revoked' | 'expired' }
  >;
  revokeSession(sessionId: string): Promise<void>;
  revokeAllForPrincipal(principalId: string): Promise<void>;
}

export interface TokenConfig {
  readonly secret: string;
  readonly accessMinutes: 15;
  readonly refreshDays: 7;
}

export async function authenticateUser(
  tenantId: string,
  email: string,
  password: string,
  repository: IdentityRepository,
  sessions: AuthenticationSessionStore,
  tokenConfig: TokenConfig,
  clock: { now(): Date },
  sessionId: string,
): Promise<{ readonly accessToken: string; readonly refreshToken: string }> {
  if (!tenantId.trim()) {
    throw new AuthenticationError('Explicit tenant is required.');
  }
  const user = await repository.findTenantUser(tenantId, normalizeEmail(email));
  if (
    user === null ||
    user.status !== 'active' ||
    !(await bcrypt.compare(password, user.passwordHash))
  ) {
    throw new AuthenticationError('Sign-in credentials are invalid.');
  }
  const now = clock.now();
  await sessions.create({
    sessionId,
    userId: user.id,
    tenantId,
    status: 'active',
  });
  const accessToken = jwt.sign(
    { sub: user.id, tenant: tenantId, roles: [] },
    tokenConfig.secret,
    { algorithm: 'HS256', expiresIn: tokenConfig.accessMinutes * 60 },
  );
  const refreshToken = jwt.sign(
    { sub: user.id, tenant: tenantId, tokenType: 'refresh', sessionId },
    tokenConfig.secret,
    { algorithm: 'HS256', expiresIn: tokenConfig.refreshDays * 24 * 60 * 60 },
  );
  void now;
  return Object.freeze({ accessToken, refreshToken });
}
