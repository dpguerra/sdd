import { AuthenticationError } from '../../../../shared/application/errors/error-hierarchy';

export type SessionStatus =
  | { readonly status: 'active'; readonly principalId: string }
  | { readonly status: 'revoked' | 'expired' };

export interface SessionStatusPort {
  getStatus(sessionId: string): Promise<SessionStatus>;
}

export interface SessionRevocationPort {
  revokeSession(sessionId: string): Promise<void>;
  revokeAllForPrincipal(principalId: string): Promise<void>;
}

export async function requireActiveSession(
  sessions: SessionStatusPort,
  sessionId: string,
  principalId: string,
): Promise<void> {
  if (!sessionId.trim() || !principalId.trim()) {
    throw new AuthenticationError('A session and principal are required.');
  }
  const status = await sessions.getStatus(sessionId);
  if (
    status === null ||
    typeof status !== 'object' ||
    status.status !== 'active' ||
    status.principalId !== principalId
  ) {
    throw new AuthenticationError(
      'The session is not active for this principal.',
    );
  }
}
