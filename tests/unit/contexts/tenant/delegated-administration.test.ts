import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createTenant } from '../../../../src/contexts/tenant/domain/tenant';
import {
  DelegationSnapshot,
  DELEGABLE_OPERATIONS,
  requireDelegatedAdministration,
} from '../../../../src/contexts/tenant/application/delegated-administration';
import { RequestContext } from '../../../../src/shared/application/security/request-context';

const parent = createTenant({
  id: 'parent',
  name: 'Parent',
  slug: 'parent',
  parentTenantId: null,
  isolationRoot: 'parent-boundary',
  createdAt: '2026-11-27T00:00:00Z',
});
const child = createTenant({
  id: 'child',
  name: 'Child',
  slug: 'child',
  parentTenantId: parent.id,
  isolationRoot: 'child-boundary',
  createdAt: '2026-11-27T00:00:00Z',
});
const context: RequestContext = {
  principal: { principalId: 'admin', sessionId: 'session' },
  scope: { kind: 'tenant', tenantId: parent.id },
  correlationId: 'correlation',
};
const snapshot: DelegationSnapshot = {
  parent,
  child,
  grant: {
    id: 'grant',
    parentTenantId: 'parent',
    childTenantId: 'child',
    allowedOperations: ['getTenant'],
    status: 'active',
    createdBy: 'child-admin',
    createdAt: '2026-11-27T00:00:00Z',
    revokedBy: null,
    revokedAt: null,
    revocationReason: null,
  },
};

function dependencies(current: DelegationSnapshot | null = snapshot) {
  return {
    sessions: {
      getStatus: vi
        .fn()
        .mockResolvedValue({ status: 'active', principalId: 'admin' }),
    },
    policy: { isAllowed: vi.fn().mockResolvedValue(true) },
    reader: { loadForValidation: vi.fn().mockResolvedValue(current) },
  };
}

describe('delegated administration validation', () => {
  it('uses the child as effective scope while retaining the authenticated parent actor', async () => {
    const deps = dependencies();
    const effective = await requireDelegatedAdministration(
      context,
      'child',
      'grant',
      'getTenant',
      deps,
    );
    expect(effective).toEqual({
      ...context,
      scope: { kind: 'tenant', tenantId: 'child' },
      delegation: {
        parentTenantId: 'parent',
        parentActorId: 'admin',
        grantId: 'grant',
      },
    });
    expect(deps.policy.isAllowed).toHaveBeenCalledWith(
      context,
      'child',
      'getTenant',
    );
    expect(deps.reader.loadForValidation).toHaveBeenCalledWith(
      'child',
      'grant',
    );
  });

  it('denies revoked, unrelated, suspended, missing, and out-of-scope grants', async () => {
    const cases: (DelegationSnapshot | null)[] = [
      null,
      { ...snapshot, grant: { ...snapshot.grant, status: 'revoked' } },
      { ...snapshot, grant: { ...snapshot.grant, revokedBy: 'child-admin' } },
      { ...snapshot, child: { ...child, parentTenantId: 'another-parent' } },
      { ...snapshot, child: { ...child, status: 'suspended' } },
      { ...snapshot, parent: { ...parent, status: 'suspended' } },
      {
        ...snapshot,
        grant: { ...snapshot.grant, allowedOperations: ['updateTenant'] },
      },
    ];
    for (const item of cases) {
      await expect(
        requireDelegatedAdministration(
          context,
          'child',
          'grant',
          'getTenant',
          dependencies(item),
        ),
      ).rejects.toMatchObject({ code: 'AUTHORIZATION_DENIED' });
    }
  });

  it('denies non-delegable operations and revalidates the session and parent authority', async () => {
    const deps = dependencies();
    await expect(
      requireDelegatedAdministration(
        context,
        'child',
        'grant',
        'createTenant',
        deps,
      ),
    ).rejects.toMatchObject({ code: 'AUTHORIZATION_DENIED' });
    expect(deps.reader.loadForValidation).not.toHaveBeenCalled();
    deps.sessions.getStatus.mockResolvedValueOnce({ status: 'revoked' });
    await expect(
      requireDelegatedAdministration(
        context,
        'child',
        'grant',
        'getTenant',
        deps,
      ),
    ).rejects.toMatchObject({ code: 'AUTHENTICATION_FAILED' });
    deps.policy.isAllowed.mockResolvedValueOnce(false);
    await expect(
      requireDelegatedAdministration(
        context,
        'child',
        'grant',
        'getTenant',
        deps,
      ),
    ).rejects.toMatchObject({ code: 'AUTHORIZATION_DENIED' });
    expect(deps.reader.loadForValidation).not.toHaveBeenCalled();
  });

  it('matches the frozen list of delegated OpenAPI operation IDs', () => {
    const openapi = readFileSync(
      'specs/001-platform-core-foundation/contracts/openapi.yaml',
      'utf8',
    );
    const match = openapi.match(
      /^ {2}applicableOperations:\r?\n((?: {4}- [A-Za-z0-9]+\r?\n)+)/m,
    );
    expect(match).not.toBeNull();
    const operations = (match?.[1] ?? '')
      .trim()
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*- /, ''));
    expect([...DELEGABLE_OPERATIONS]).toEqual(operations);
  });

  it('retains the authenticated parent identity when the caller context changes', async () => {
    const deps = dependencies();
    const mutableContext = {
      principal: { ...context.principal },
      scope: { kind: 'tenant' as const, tenantId: 'parent' },
      correlationId: context.correlationId,
    };
    deps.policy.isAllowed.mockImplementationOnce(async () => {
      mutableContext.principal.principalId = 'changed';
      mutableContext.scope.tenantId = 'changed';
      return true;
    });
    const effective = await requireDelegatedAdministration(
      mutableContext,
      'child',
      'grant',
      'getTenant',
      deps,
    );
    expect(effective.principal.principalId).toBe('admin');
    expect(effective.delegation.parentTenantId).toBe('parent');
  });
});
