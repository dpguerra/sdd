import { describe, expect, it, vi } from 'vitest';
import {
  bootstrapTenantAdmin,
  InitialAdminCommit,
} from '../../../../src/contexts/identity-access/application/bootstrap-tenant-admin';
import { RequestContext } from '../../../../src/shared/application/security/request-context';
import { ValidationError } from '../../../../src/shared/application/errors/error-hierarchy';

const platform: RequestContext = {
  principal: { principalId: 'operator', sessionId: 'session' },
  scope: { kind: 'platform' },
  correlationId: 'correlation',
};
const input = {
  tenantId: 'tenant',
  email: 'admin@example.com',
  password: 'a password',
  displayName: 'Admin',
};

function dependencies() {
  const commits: InitialAdminCommit[] = [];
  return {
    commits,
    sessions: {
      getStatus: vi
        .fn()
        .mockResolvedValue({ status: 'active', principalId: 'operator' }),
    },
    authorization: { authorize: vi.fn().mockResolvedValue({ allowed: true }) },
    inputValidator: { validate: vi.fn().mockResolvedValue(undefined) },
    passwordHasher: { hash: vi.fn().mockResolvedValue('secure-hash') },
    identity: {
      newUserId: vi
        .fn()
        .mockReturnValueOnce('user-1')
        .mockReturnValue('user-2'),
    },
    clock: { now: vi.fn().mockReturnValue('2026-11-27T00:00:00.000Z') },
    roles: {
      tenantAdminRoleId: vi.fn().mockResolvedValue('tenant-admin-role'),
    },
    repository: {
      tryBootstrap: vi.fn(async (commit: InitialAdminCommit) => {
        if (commits.length) {
          return { outcome: 'already_bootstrapped' } as const;
        }
        commits.push(commit);
        return { outcome: 'created' } as const;
      }),
    },
  };
}

describe('initial tenant administrator bootstrap', () => {
  it('creates exactly one effective bootstrap through the atomic port under concurrent attempts', async () => {
    const deps = dependencies();
    const attempts = await Promise.allSettled([
      bootstrapTenantAdmin(platform, input, deps),
      bootstrapTenantAdmin(platform, input, deps),
    ]);
    expect(
      attempts.filter((attempt) => attempt.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(
      attempts.filter((attempt) => attempt.status === 'rejected'),
    ).toHaveLength(1);
    expect(deps.commits).toHaveLength(1);
    const commit = deps.commits[0];
    expect(commit).toMatchObject({
      user: {
        id: 'user-1',
        tenantId: 'tenant',
        email: 'admin@example.com',
        passwordHash: 'secure-hash',
        status: 'active',
        createdAt: '2026-11-27T00:00:00.000Z',
        updatedAt: '2026-11-27T00:00:00.000Z',
        lastLoginAt: null,
        deactivatedAt: null,
      },
      assignment: {
        userId: 'user-1',
        tenantId: 'tenant',
        roleId: 'tenant-admin-role',
        assignedBy: 'operator',
        assignedAt: '2026-11-27T00:00:00.000Z',
      },
    });
    const success = attempts.find((attempt) => attempt.status === 'fulfilled');
    expect(success?.status === 'fulfilled' && success.value).not.toHaveProperty(
      'passwordHash',
    );
    expect(JSON.stringify(commit)).not.toContain(input.password);
  });

  it('denies tenant-scoped or unauthorized callers before hashing or committing', async () => {
    const deps = dependencies();
    const tenantContext: RequestContext = {
      ...platform,
      scope: { kind: 'tenant', tenantId: 'tenant' },
    };
    await expect(
      bootstrapTenantAdmin(tenantContext, input, deps),
    ).rejects.toMatchObject({ code: 'AUTHORIZATION_DENIED' });
    deps.authorization.authorize.mockResolvedValueOnce({
      allowed: false,
      reason: 'denied',
    });
    await expect(
      bootstrapTenantAdmin(platform, input, deps),
    ).rejects.toMatchObject({ code: 'AUTHORIZATION_DENIED' });
    expect(deps.passwordHasher.hash).not.toHaveBeenCalled();
    expect(deps.repository.tryBootstrap).not.toHaveBeenCalled();
  });

  it('denies a revoked session before creating an administrator', async () => {
    const deps = dependencies();
    deps.sessions.getStatus.mockResolvedValueOnce({ status: 'revoked' });
    await expect(
      bootstrapTenantAdmin(platform, input, deps),
    ).rejects.toMatchObject({ code: 'AUTHENTICATION_FAILED' });
    expect(deps.repository.tryBootstrap).not.toHaveBeenCalled();
  });

  it('rejects an existing administrator without producing a successful result', async () => {
    const deps = dependencies();
    deps.repository.tryBootstrap.mockResolvedValueOnce({
      outcome: 'already_bootstrapped',
    });
    await expect(
      bootstrapTenantAdmin(platform, input, deps),
    ).rejects.toMatchObject({
      code: 'ALREADY_BOOTSTRAPPED',
    });
    expect(deps.commits).toHaveLength(0);
  });

  it('does not hash or commit when input validation fails', async () => {
    const deps = dependencies();
    deps.inputValidator.validate.mockRejectedValueOnce(
      new ValidationError('invalid input'),
    );
    await expect(bootstrapTenantAdmin(platform, input, deps)).rejects.toThrow(
      'invalid input',
    );
    expect(deps.passwordHasher.hash).not.toHaveBeenCalled();
    expect(deps.repository.tryBootstrap).not.toHaveBeenCalled();
  });

  it('fails closed if the clock does not supply a valid timestamp', async () => {
    const deps = dependencies();
    deps.clock.now.mockReturnValueOnce('not-a-timestamp');
    await expect(
      bootstrapTenantAdmin(platform, input, deps),
    ).rejects.toMatchObject({
      code: 'INFRASTRUCTURE_FAILED',
    });
    expect(deps.repository.tryBootstrap).not.toHaveBeenCalled();
  });

  it('uses the authenticated identity and validated input snapshot across async calls', async () => {
    const deps = dependencies();
    const mutableContext = {
      principal: { ...platform.principal },
      scope: { kind: 'platform' as const },
      correlationId: platform.correlationId,
    };
    const submitted = { ...input };
    deps.authorization.authorize.mockImplementationOnce(async () => {
      mutableContext.principal.principalId = 'changed';
      return { allowed: true };
    });
    deps.inputValidator.validate.mockImplementationOnce(async () => {
      submitted.tenantId = 'changed';
      submitted.email = 'changed@example.com';
    });
    const user = await bootstrapTenantAdmin(mutableContext, submitted, deps);
    expect(user).toMatchObject({
      tenantId: 'tenant',
      email: 'admin@example.com',
    });
    expect(deps.commits[0]?.assignment.assignedBy).toBe('operator');
  });
});
