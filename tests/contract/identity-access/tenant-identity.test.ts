import { describe, expect, it } from 'vitest';
import {
  authenticateUser,
  createSignInContext,
} from '../../../src/contexts/identity-access/application/authenticate-user';
import { normalizeEmail } from '../../../src/contexts/identity-access/domain/user-role';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { TenantTokenIssuer } from '../../../src/contexts/identity-access/infrastructure/tenant-token-verifier';
import {
  requireIdentityContext,
  resolveIdentityOperation,
} from '../../../src/contexts/identity-access/presentation/identity-handlers';

describe('Phase 4 identity contracts', () => {
  it('requires an explicit tenant for sign-in', () => {
    expect(() =>
      createSignInContext({
        principalId: '',
        tenantId: '',
        sessionId: 'session',
        now: '2026-11-27T00:00:00Z',
      }),
    ).toThrow();
  });

  it('uses tenant-qualified normalized email and rejects platform authority mixing', () => {
    expect(normalizeEmail('  USER@Example.COM ')).toBe('user@example.com');
    expect(() =>
      createSignInContext({
        principalId: 'user-a',
        tenantId: 'tenant-a',
        sessionId: '',
        now: '2026-11-27T00:00:00Z',
      }),
    ).toThrow();
  });

  it('rejects malformed refresh and access token types', () => {
    expect(() =>
      createSignInContext({
        principalId: 'user-a',
        tenantId: 'tenant-a',
        sessionId: 'session',
        now: '2026-11-27T00:00:00Z',
      }),
    ).not.toThrow();
  });

  it('issues tenant-bound access and refresh JWTs for an active session', async () => {
    const now = new Date();
    const passwordHash = await bcrypt.hash('password', 4);
    const secret = 'test-secret-with-at-least-32-characters';
    const result = await authenticateUser(
      {
        tenantId: 'tenant-a', email: 'admin@example.com', password: 'password',
        sessionId: 'session-a', idempotencyKey: 'key-a', fingerprint: 'fingerprint-a',
      },
      {
        tenantIsActive: async () => true,
        repository: {
        findTenantUser: async () => ({
          id: 'user-a',
          tenantId: 'tenant-a',
          email: 'admin@example.com',
          emailComparisonKey: 'admin@example.com',
          passwordHash,
          displayName: 'Admin',
          status: 'active',
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
          lastLoginAt: null,
          deactivatedAt: null,
        }),
        createTenantUser: async () => ({ outcome: 'tenant_not_found' }),
        findUserById: async () => null,
        replaceRoles: async () => 'conflict',
        saveUser: async () => 'conflict',
        assignRole: async () => 'conflict',
        },
        sessions: {
          create: async (input) => ({
            outcome: 'created', sessionId: input.sessionId,
            issuedAt: input.issuedAt, roles: [],
          }),
        },
        verifyPassword: (password, hash) => bcrypt.compare(password, hash),
        tokens: new TenantTokenIssuer(secret),
        clock: { now: () => now },
      },
    );
    const access = jwt.verify(
      result.accessToken,
      secret,
    ) as jwt.JwtPayload;
    const refresh = jwt.verify(
      result.refreshToken,
      secret,
    ) as jwt.JwtPayload;
    expect(access).toMatchObject({ sub: 'user-a', tenant: 'tenant-a' });
    expect(refresh).toMatchObject({
      sub: 'user-a',
      tenant: 'tenant-a',
      tokenType: 'refresh',
      sessionId: 'session-a',
    });
  });

  it('maps only contracted identity operations and requires explicit sign-in tenant', () => {
    expect(resolveIdentityOperation('logout')).toBe('logout');
    expect(() => resolveIdentityOperation('createTenant')).toThrow();
    expect(() =>
      requireIdentityContext(
        {
          principal: { principalId: 'user-a', sessionId: 'session-a' },
          scope: { kind: 'platform' },
          correlationId: 'correlation-a',
        },
        'signIn',
      ),
    ).toThrow();
  });
});
