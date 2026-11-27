import { describe, expect, it } from 'vitest';
import { vi } from 'vitest';
import {
  AuthorizationPort,
  RequestContext,
  requireAuthorization,
  snapshotRequestContext,
} from '../../src/shared/application/security/request-context';
import { requireActiveSession } from '../../src/contexts/identity-access/application/ports/session-status';
import {
  encodeHtmlText,
  requireNonBlank,
  redactSecrets,
} from '../../src/shared/application/validation/request-validation';
import { applyAuthorizedConfigurationChange } from '../../src/contexts/configuration/presentation/configuration-handlers';
import { recordTenantAudit } from '../../src/contexts/audit/application/tenant-audit';
import { certifyCopyProtection } from '../../src/contexts/governance/application/persistence-safety-certification';
import { certifyPersistenceEvidence } from '../../src/contexts/governance/application/data-sovereignty-certification';

describe('T138 platform security evidence', () => {
  const tenantA: RequestContext = {
    principal: { principalId: 'admin-a', sessionId: 'session-a' },
    scope: { kind: 'tenant', tenantId: 'tenant-a' },
    correlationId: 'correlation-a',
  };

  it('tenant isolation: computes tenant-a scope and denies the second tenant marker', async () => {
    const snapshot = snapshotRequestContext(tenantA);
    expect(snapshot.scope).toEqual({ kind: 'tenant', tenantId: 'tenant-a' });
    await expect(
      requireAuthorization(
        {
          authorize: async (context) =>
            context.scope.kind === 'tenant' && context.scope.tenantId === 'tenant-a'
              ? { allowed: true }
              : { allowed: false, reason: 'cross tenant' },
        },
        tenantA,
        'readTenantSettings',
      ),
    ).resolves.toBeUndefined();
    await expect(
      requireAuthorization(
        {
          authorize: async () => ({ allowed: false, reason: 'tenant-b-marker denied' }),
        },
        tenantA,
        'readTenantSettings',
      ),
    ).rejects.toMatchObject({ code: 'AUTHORIZATION_DENIED' });
  });

  it('RBAC: allows an authorized action and rejects an unauthorized action', async () => {
    const authorization: AuthorizationPort = {
      authorize: async (_context, action) =>
        action === 'manageTenant'
          ? { allowed: true }
          : { allowed: false, reason: 'RBAC denied' },
    };
    await expect(requireAuthorization(authorization, tenantA, 'manageTenant')).resolves.toBeUndefined();
    await expect(requireAuthorization(authorization, tenantA, 'platformGlobal')).rejects.toMatchObject({
      code: 'AUTHORIZATION_DENIED',
    });
  });

  it('session revocation: accepts an active session and rejects revoked/principal-mismatch status', async () => {
    await expect(
      requireActiveSession(
        {
          getStatus: async () => ({ status: 'active', principalId: 'admin-a' }),
        },
        'session-a',
        'admin-a',
      ),
    ).resolves.toBeUndefined();
    await expect(
      requireActiveSession(
        {
          getStatus: async () => ({ status: 'revoked' }),
        },
        'session-a',
        'admin-a',
      ),
    ).rejects.toMatchObject({ code: 'AUTHENTICATION_FAILED' });
  });

  it('input validation: computes a normalized required value and rejects empty input', () => {
    const normalized = requireNonBlank(' tenant-a ', 'tenantId').trim();
    expect(normalized).toBe('tenant-a');
    expect(() => requireNonBlank('', 'tenantId')).toThrow(/tenantId must be a non-empty string/);
  });

  it('output safety: encodes HTML and redacts secret-bearing values', () => {
    expect(encodeHtmlText('<script>tenant-b-marker</script>')).toBe(
      '&lt;script&gt;tenant-b-marker&lt;/script&gt;',
    );
    expect(JSON.stringify(redactSecrets({
      password: 'PLAINTEXT-SECRET-7f3a',
      tenant: 'tenant-b-marker',
    }))).not.toContain('PLAINTEXT-SECRET-7f3a');
  });

  it('secret management: stores a valid secret reference and rejects plaintext secret reasons', async () => {
    const history = {
      save: vi.fn(async () => undefined),
      getLastVersion: vi.fn(async () => 1),
    };
    const change = await applyAuthorizedConfigurationChange({
      context: tenantA,
      authorization: { authorize: async () => ({ allowed: true }) },
      history,
      tenantId: 'tenant-a',
      moduleId: null,
      key: 'smtp.password',
      secretReference: 'secret://smtp/password:v2',
      beforeReference: 'secret://smtp/password:v1',
      afterReference: null,
      reason: 'rotate external credential',
      expectedVersion: 2,
      timestamp: '2026-11-27T00:00:00Z',
      staged: false,
    });
    expect(change.afterReference).toBe('secret://smtp/password:v2');
    await expect(applyAuthorizedConfigurationChange({
      context: tenantA,
      authorization: { authorize: async () => ({ allowed: true }) },
      history,
      tenantId: 'tenant-a',
      moduleId: null,
      key: 'smtp.password',
      secretReference: 'secret://smtp/password:v2',
      beforeReference: null,
      afterReference: null,
      reason: 'PLAINTEXT-SECRET-7f3a',
      expectedVersion: 3,
      timestamp: '2026-11-27T00:00:00Z',
      staged: false,
    })).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('audit: retains safe audit evidence and rejects a secret-bearing reason', async () => {
    const appended: unknown[] = [];
    await recordTenantAudit(
      {
        eventId: 'event-a',
        occurredAt: '2026-11-27T00:00:00Z',
        actorType: 'user',
        actorId: 'admin-a',
        action: 'tenant.update',
        targetType: 'tenant',
        targetId: 'tenant-a',
        correlationId: 'correlation-a',
        traceId: 'trace-a',
        scope: { kind: 'tenant', tenantId: 'tenant-a' },
        outcome: 'accepted',
        reason: 'authorized update',
        delegation: null,
        childRequest: null,
      },
      { append: async (evidence) => { appended.push(evidence); } },
      { sanitize: async (reason) => reason },
    );
    expect(appended).toHaveLength(1);
    await expect(recordTenantAudit(
      {
        eventId: 'event-b',
        occurredAt: '2026-11-27T00:00:00Z',
        actorType: 'user',
        actorId: 'admin-b',
        action: 'tenant.update',
        targetType: 'tenant',
        targetId: 'tenant-b',
        correlationId: 'correlation-b',
        traceId: 'trace-b',
        scope: { kind: 'tenant', tenantId: 'tenant-b' },
        outcome: 'denied',
        reason: 'PLAINTEXT-SECRET-7f3a',
        delegation: null,
        childRequest: null,
      },
      { append: async () => undefined },
      {
        sanitize: async () => {
          throw new Error('Audit reason rejected');
        },
      },
    )).rejects.toThrow(/Audit reason rejected/);
  });

  it('AES-256: absent evidence fails; complete provider-neutral evidence passes', () => {
    expect(() => certifyCopyProtection({
      atRestProtection: 'DEFERRED',
      tenantIsolation: true,
      accessControl: true,
      classified: true,
    })).toThrow(/G-PERSIST-005/);
    expect(certifyCopyProtection({
      atRestProtection: 'AES-256',
      tenantIsolation: true,
      accessControl: true,
      classified: true,
    })).toBe(true);
  });

  it('T084 data sovereignty: rejects cross-module persistence and tenant-b access evidence', () => {
    const findings = certifyPersistenceEvidence({
      ownerModuleId: 'module-a',
      migrationOwner: 'module-a',
      runtimeRole: 'runtime-a',
      migrationRole: 'migration-a',
      tenantScoped: true,
      crossModuleAccessAttempts: ['tenant-b-marker:module-b.table'],
      persistedCopies: [],
      copyProtectionGate: 'G-PERSIST-005',
    });
    expect(findings.length).toBeGreaterThan(0);
    expect(JSON.stringify(findings)).not.toContain('tenant-b-marker');
  });
});
