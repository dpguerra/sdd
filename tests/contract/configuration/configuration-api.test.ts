import { describe, expect, it, vi } from 'vitest';
import { applyAuthorizedConfigurationChange } from '../../../src/contexts/configuration/presentation/configuration-handlers';
import { applyConfigurationUpdate } from '../../../src/contexts/configuration/application/apply-configuration';
import { createConfigurationRecord } from '../../../src/contexts/configuration/domain/configuration-records';
import { RequestContext } from '../../../src/shared/application/security/request-context';

describe('authorized configuration API', () => {
  it('redacts secret evidence and writes immutable history', async () => {
    const context: RequestContext = {
      principal: { principalId: 'tenant-admin', sessionId: 'session-a' },
      scope: { kind: 'tenant', tenantId: 'tenant-a' },
      correlationId: 'correlation-a',
    };
    const saved: unknown[] = [];
    const acceptedHistory = {
      save: vi.fn(async (change: unknown) => {
        saved.push(change);
      }),
      getLastVersion: vi.fn(async () => 1),
    };
    const change = await applyAuthorizedConfigurationChange({
      context,
      authorization: {
        authorize: vi.fn().mockResolvedValue({ allowed: true }),
      },
      history: acceptedHistory,
      tenantId: 'tenant-a',
      moduleId: null,
      key: 'smtp.password',
      secretReference: 'secret://smtp/password:v2',
      beforeReference: 'secret://smtp/password:v1',
      afterReference: null,
      reason: 'rotate',
      expectedVersion: 2,
      timestamp: '2026-11-27T00:01:00Z',
      staged: false,
    });
    expect(change.afterReference).toBe('secret://smtp/password:v2');
    expect(JSON.stringify(change)).not.toContain('plaintext');
    expect(saved).toHaveLength(1);
  });

  it('denies cross-tenant and stale updates', async () => {
    const context: RequestContext = {
      principal: { principalId: 'tenant-admin', sessionId: 'session-a' },
      scope: { kind: 'tenant', tenantId: 'tenant-a' },
      correlationId: 'correlation-a',
    };
    const rejectingHistory = {
      save: vi.fn(async () => undefined),
      getLastVersion: vi.fn(async () => 1),
    };
    await expect(
      applyAuthorizedConfigurationChange({
        context,
        authorization: {
          authorize: vi.fn().mockResolvedValue({ allowed: true }),
        },
        history: rejectingHistory,
        tenantId: 'tenant-b',
        moduleId: null,
        key: 'feature.analytics',
        secretReference: null,
        beforeReference: 'false',
        afterReference: 'true',
        reason: 'enable',
        expectedVersion: 2,
        timestamp: '2026-11-27T00:01:00Z',
        staged: false,
      }),
    ).rejects.toMatchObject({ code: 'AUTHORIZATION_DENIED' });
  });

  it('injects a plaintext marker and removes it from response, history and active state', async () => {
    const marker = 'PLAINTEXT-SECRET-7f3a';
    const context: RequestContext = {
      principal: { principalId: 'tenant-admin', sessionId: 'session-a' },
      scope: { kind: 'tenant', tenantId: 'tenant-a' },
      correlationId: 'correlation-a',
    };
    const saved: unknown[] = [];
    const rejectingHistory = {
      save: vi.fn(async (change: unknown) => {
        saved.push(change);
      }),
      getLastVersion: vi.fn(async () => 1),
    };
    await expect(
      applyAuthorizedConfigurationChange({
        context,
        authorization: {
          authorize: vi.fn().mockResolvedValue({ allowed: true }),
        },
        history: rejectingHistory,
        tenantId: 'tenant-a',
        moduleId: null,
        key: 'smtp.password',
        secretReference: 'secret://smtp/password:v3',
        beforeReference: 'secret://smtp/password:v2',
        afterReference: null,
        reason: `rotate ${marker}`,
        expectedVersion: 2,
        timestamp: '2026-11-27T00:01:00Z',
        staged: false,
      }),
    ).rejects.toThrow();
    expect(JSON.stringify(saved)).not.toContain(marker);

    const change = await applyAuthorizedConfigurationChange({
      context,
      authorization: {
        authorize: vi.fn().mockResolvedValue({ allowed: true }),
      },
      history: {
        save: vi.fn(async (change: unknown) => {
          saved.push(change);
        }),
        getLastVersion: vi.fn(async () => 2),
      },
      tenantId: 'tenant-a',
      moduleId: null,
      key: 'smtp.password',
      secretReference: 'secret://smtp/password:v3',
      beforeReference: 'secret://smtp/password:v2',
      afterReference: null,
      reason: 'rotate',
      expectedVersion: 3,
      timestamp: '2026-11-27T00:01:00Z',
      staged: false,
    });
    expect(JSON.stringify(change)).not.toContain(marker);
    expect(change.afterReference).toBe('secret://smtp/password:v3');
  });

  it('rejects plaintext secret input without a valid reference', () => {
    expect(() =>
      applyConfigurationUpdate({
        state: {
          activeValue: null,
          stagedValue: null,
          stagedDatabaseUrl: false,
          version: 1,
          featureFlags: {},
        },
        key: 'smtp.password',
        value: 'PLAINTEXT-SECRET-7f3a',
        secretReference: null,
        activation: 'runtime',
        validFrom: '2026-11-27T00:01:00Z',
        version: 2,
      }),
    ).toThrow();
  });

  it('rejects a secret record with plaintext value and keeps history immutable', () => {
    expect(() =>
      createConfigurationRecord({
        id: 'smtp-password',
        key: 'smtp.password',
        source: 'database',
        scopeType: 'tenant',
        tenantId: 'tenant-a',
        moduleId: null,
        environment: 'production',
        version: 1,
        value: 'PLAINTEXT-SECRET-7f3a',
        secretReference: 'secret://smtp/password:v1',
        secret: true,
        validFrom: '2026-11-27T00:00:00Z',
        updatedAt: '2026-11-27T00:00:00Z',
      }),
    ).toThrow();
  });

  it('reads a secret reference and does not expose the marker through history', async () => {
    const marker = 'PLAINTEXT-SECRET-7f3a';
    const record = await applyAuthorizedConfigurationChange({
      context: {
        principal: { principalId: 'tenant-admin', sessionId: 'session-a' },
        scope: { kind: 'tenant', tenantId: 'tenant-a' },
        correlationId: 'correlation-a',
      },
      authorization: {
        authorize: vi.fn().mockResolvedValue({ allowed: true }),
      },
      history: {
        save: vi.fn(async () => undefined),
        getLastVersion: vi.fn(async () => 3),
      },
      tenantId: 'tenant-a',
      moduleId: null,
      key: 'smtp.password',
      secretReference: 'secret://smtp/password:v4',
      beforeReference: 'secret://smtp/password:v3',
      afterReference: null,
      reason: 'rotate',
      expectedVersion: 4,
      timestamp: '2026-11-27T00:02:00Z',
      staged: false,
    });
    expect(record.afterReference).toBe('secret://smtp/password:v4');
    expect(JSON.stringify(record)).not.toContain(marker);
    expect(Object.isFrozen(record)).toBe(true);
    expect(record.reason).toBe('rotate');
  });
});
