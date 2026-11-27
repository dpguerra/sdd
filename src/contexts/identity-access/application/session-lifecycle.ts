import { AuthenticationError } from '../../../shared/application/errors/error-hierarchy';
import {
  SessionStatusPort,
  SessionRevocationPort,
} from './ports/session-status';

export async function logoutSession(
  sessionId: string,
  principalId: string,
  revoker: SessionRevocationPort,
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
