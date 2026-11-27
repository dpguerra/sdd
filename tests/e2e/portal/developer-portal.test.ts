import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  issueDeveloperCredential,
  revokeDeveloperCredential,
} from '../../../src/contexts/identity-access/application/developer-credentials/manage-credentials';
import {
  AuthorizationDecision,
  RequestContext,
} from '../../../src/shared/application/security/request-context';

const context: RequestContext = {
  principal: { principalId: 'developer-a', sessionId: 'session-a' },
  scope: { kind: 'tenant', tenantId: 'tenant-a' },
  correlationId: 'correlation-a',
};

describe('developer portal external workflow', () => {
  it('issues an issuance-only secret verifier for allowlisted tooling scopes', async () => {
    const records = new Map<string, unknown>();
    const secretMarker = 'DEVELOPER-PLAINTEXT-7f3a';
    const issued = await issueDeveloperCredential(
      context,
      {
        tenantId: 'tenant-a',
        label: 'partner tooling',
        scopes: ['documentation:read', 'sdk:interop'],
      },
      {
        authorization: {
          authorize: vi.fn(
            async (): Promise<AuthorizationDecision> => ({ allowed: true }),
          ),
        },
        sessions: {
          getStatus: vi.fn(async () => ({
            status: 'active' as const,
            principalId: 'developer-a',
          })),
        },
        clock: { now: () => '2026-11-27T00:00:00Z' },
        identity: { newCredentialId: () => 'credential-a' },
        secretGenerator: () => secretMarker,
        store: {
          save: async (credential) => {
            records.set(credential.id, credential);
          },
          find: async () => null,
        },
      },
    );
    expect(issued.plaintextSecret).toBe(secretMarker);
    expect(JSON.stringify(records.get('credential-a'))).not.toContain(secretMarker);
    expect(records.get('credential-a')).toMatchObject({
      tenantId: 'tenant-a',
      status: 'active',
      secretVerifier: createHash('sha256').update(secretMarker).digest('hex'),
    });
  });

  it('rejects tenant-business scopes, cross-tenant context, and revokes issuance', async () => {
    const baseDependencies = {
      authorization: {
        authorize: vi.fn(
          async (): Promise<AuthorizationDecision> => ({ allowed: true }),
        ),
      },
      sessions: {
        getStatus: vi.fn(async () => ({
          status: 'active' as const,
          principalId: 'developer-a',
        })),
      },
      clock: { now: () => '2026-11-27T00:00:00Z' },
      identity: { newCredentialId: () => 'credential-a' },
      secretGenerator: () => 'issuer-secret',
      store: {
        save: vi.fn(async () => undefined),
        find: vi.fn(async () => null),
      },
    };
    await expect(
      issueDeveloperCredential(
        context,
        {
          tenantId: 'tenant-a',
          label: 'invalid',
          scopes: ['tenant:business'],
        },
        baseDependencies,
      ),
    ).rejects.toBeDefined();
    await expect(
      issueDeveloperCredential(
        context,
        {
          tenantId: 'tenant-b',
          label: 'cross tenant',
          scopes: ['documentation:read'],
        },
        baseDependencies,
      ),
    ).rejects.toBeDefined();

    const credential = {
      id: 'credential-a',
      tenantId: 'tenant-a',
      ownerUserId: 'developer-a',
      label: 'partner tooling',
      status: 'active' as const,
      createdAt: '2026-11-27T00:00:00Z',
      expiresAt: null,
      lastUsedAt: null,
      revokedAt: null,
      secretVerifier: createHash('sha256').update('issuer-secret').digest('hex'),
      scopes: ['documentation:read'] as const,
    };
    const revoked = await revokeDeveloperCredential(
      context,
      'tenant-a',
      'credential-a',
      {
        ...baseDependencies,
        store: {
          save: vi.fn(async () => undefined),
          find: vi.fn(async () => credential),
        },
      },
    );
    expect(revoked.status).toBe('revoked');
  });
});
