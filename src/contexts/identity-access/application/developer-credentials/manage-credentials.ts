import { createHash, timingSafeEqual } from 'node:crypto';
import {
  AuthorizationError,
  ValidationError,
} from '../../../../shared/application/errors/error-hierarchy';
import {
  AuthorizationPort,
  RequestContext,
  requireAuthorization,
  snapshotRequestContext,
} from '../../../../shared/application/security/request-context';
import {
  requireActiveSession,
  SessionStatusPort,
} from '../ports/session-status';

export type DeveloperCredentialScope =
  | 'documentation:read'
  | 'sdk:interop'
  | 'module:scaffold'
  | 'event:subscribe';

export interface ApiCredential {
  readonly id: string;
  readonly tenantId: string;
  readonly ownerUserId: string;
  readonly label: string;
  readonly status: 'active' | 'revoked' | 'expired';
  readonly createdAt: string;
  readonly expiresAt: string | null;
  readonly lastUsedAt: string | null;
  readonly revokedAt: string | null;
  readonly secretVerifier: string;
  readonly scopes: readonly DeveloperCredentialScope[];
}

export interface IssuedDeveloperCredential {
  readonly credential: ApiCredential;
  readonly plaintextSecret: string;
}

export interface DeveloperCredentialDependencies {
  readonly authorization: AuthorizationPort;
  readonly sessions: SessionStatusPort;
  readonly clock: { now(): string };
  readonly identity: { newCredentialId(): string };
  readonly secretGenerator: () => string;
  readonly store: {
    save(credential: ApiCredential): Promise<void>;
    find(tenantId: string, credentialId: string): Promise<ApiCredential | null>;
  };
}

function isAllowedDeveloperCredentialScope(
  scope: string,
): scope is DeveloperCredentialScope {
  return (
    scope === 'documentation:read' ||
    scope === 'sdk:interop' ||
    scope === 'module:scaffold' ||
    scope === 'event:subscribe'
  );
}

function hashSecret(secret: string): string {
  return createHash('sha256').update(secret, 'utf8').digest('hex');
}

export async function issueDeveloperCredential(
  context: RequestContext,
  input: {
    tenantId: string;
    label: string;
    scopes: readonly string[];
  },
  dependencies: DeveloperCredentialDependencies,
): Promise<IssuedDeveloperCredential> {
  const snapshot = snapshotRequestContext(context);
  if (snapshot.scope.kind !== 'tenant' || snapshot.scope.tenantId !== input.tenantId) {
    throw new AuthorizationError('Developer credentials require the authoritative tenant context.');
  }
  await requireActiveSession(dependencies.sessions, snapshot.principal.sessionId, snapshot.principal.principalId);
  await requireAuthorization(dependencies.authorization, snapshot, 'manageDeveloperCredentials');
  if (!input.label.trim()) throw new ValidationError('Credential label is required.');
  if (input.scopes.length === 0) throw new ValidationError('At least one tooling scope is required.');
  if (input.scopes.some((scope) => !isAllowedDeveloperCredentialScope(scope))) {
    throw new AuthorizationError('Tenant-business capability scopes are not permitted.');
  }
  const validatedScopes = Object.freeze(
    input.scopes.filter(isAllowedDeveloperCredentialScope),
  );
  const plaintextSecret = dependencies.secretGenerator();
  if (!plaintextSecret.trim()) throw new ValidationError('Credential secret generation failed.');
  const credential: ApiCredential = Object.freeze({
    id: dependencies.identity.newCredentialId(),
    tenantId: input.tenantId,
    ownerUserId: snapshot.principal.principalId,
    label: input.label,
    status: 'active',
    createdAt: dependencies.clock.now(),
    expiresAt: null,
    lastUsedAt: null,
    revokedAt: null,
    secretVerifier: hashSecret(plaintextSecret),
    scopes: validatedScopes,
  });
  await dependencies.store.save(credential);
  return Object.freeze({ credential, plaintextSecret });
}

export async function revokeDeveloperCredential(
  context: RequestContext,
  tenantId: string,
  credentialId: string,
  dependencies: DeveloperCredentialDependencies,
): Promise<ApiCredential> {
  const snapshot = snapshotRequestContext(context);
  if (snapshot.scope.kind !== 'tenant' || snapshot.scope.tenantId !== tenantId) {
    throw new AuthorizationError('Developer credential revocation requires tenant authority.');
  }
  await requireActiveSession(dependencies.sessions, snapshot.principal.sessionId, snapshot.principal.principalId);
  await requireAuthorization(dependencies.authorization, snapshot, 'manageDeveloperCredentials');
  const credential = await dependencies.store.find(tenantId, credentialId);
  if (credential === null) throw new ValidationError('Developer credential was not found.');
  if (credential.ownerUserId !== snapshot.principal.principalId) {
    throw new AuthorizationError('Developer credential owner is required.');
  }
  const revoked = Object.freeze({
    ...credential,
    status: 'revoked' as const,
    revokedAt: dependencies.clock.now(),
  });
  await dependencies.store.save(revoked);
  return revoked;
}

export function verifyDeveloperCredentialSecret(secret: string, verifier: string): boolean {
  const actual = Buffer.from(hashSecret(secret), 'hex');
  const expected = Buffer.from(verifier, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
