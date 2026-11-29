import { AuthenticationError } from '../../../shared/application/errors/error-hierarchy';
import {
  SessionStatusPort,
  SessionRevocationPort,
} from './ports/session-status';

export interface RefreshClaims {
  readonly principalId: string;
  readonly tenantId: string;
  readonly sessionId: string;
  readonly generation: number;
}

export interface AuthenticationAuditEvent {
  readonly action: 'login' | 'refresh' | 'logout';
  readonly outcome: 'accepted' | 'denied';
  readonly tenantId: string | null;
  readonly principalId: string | null;
  readonly sessionId: string | null;
  readonly correlationId: string;
  readonly occurredAt: string;
}

export interface AuthenticationAuditEffects {
  recordAuthentication(event: AuthenticationAuditEvent): Promise<void>;
}

export interface RefreshTokenVerifierPort {
  verifyRefresh(token: string): RefreshClaims;
}

export interface RefreshSessionPort {
  rotate(input: RefreshClaims & {
    readonly idempotencyKey: string;
    readonly fingerprint: string;
    readonly issuedAt: number;
    readonly correlationId: string;
  }): Promise<
    | { readonly outcome: 'rotated'; readonly generation: number; readonly issuedAt: number; readonly roles: readonly string[] }
    | { readonly outcome: 'invalid' }
    | { readonly outcome: 'idempotency_conflict' }
  >;
}

export interface TenantSessionRevocationPort {
  revokeCurrent(input: {
    readonly tenantId: string;
    readonly principalId: string;
    readonly sessionId: string;
    readonly correlationId: string;
  }): Promise<boolean>;
}

export async function logoutSession(
  sessionId: string,
  principalId: string,
  revoker: Pick<SessionRevocationPort, 'revokeSession'>,
): Promise<void> {
  if (!sessionId.trim() || !principalId.trim()) {
    throw new AuthenticationError('Session identity is required.');
  }
  await revoker.revokeSession(sessionId);
}

export async function deactivateSessions(
  principalId: string,
  revoker: SessionRevocationPort,
): Promise<void> {
  if (!principalId.trim()) {
    throw new AuthenticationError('Principal identity is required.');
  }
  await revoker.revokeAllForPrincipal(principalId);
}

export async function validateSessionStatus(
  sessions: SessionStatusPort,
  sessionId: string,
  principalId: string,
): Promise<void> {
  let status;
  try {
    status = await sessions.getStatus(sessionId);
  } catch {
    throw new AuthenticationError('Session status is unavailable.');
  }
  if (
    status === null ||
    typeof status !== 'object' ||
    status.status !== 'active' ||
    status.principalId !== principalId
  ) {
    throw new AuthenticationError('Session is not active for this principal.');
  }
}
