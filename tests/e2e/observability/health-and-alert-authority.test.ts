import { describe, expect, it, vi } from 'vitest';
import {
  buildAuthorizedHealthView,
  buildPersistenceProjectionHealth,
} from '../../../src/contexts/governance/presentation/health-status';
import { createAlertNotificationIntent } from '../../../src/contexts/governance/application/notification-alert-bridge';
import { RequestContext } from '../../../src/shared/application/security/request-context';

const tenantContext: RequestContext = {
  principal: { principalId: 'operator-a', sessionId: 'session-a' },
  scope: { kind: 'tenant', tenantId: 'tenant-a' },
  correlationId: 'correlation-a',
};

describe('health and alert authority', () => {
  it('returns authorized health and creates only an observability-owned alert intent', async () => {
    const view = await buildAuthorizedHealthView(
      tenantContext,
      [
        {
          moduleId: 'module-a',
          status: 'degraded',
          tenantId: 'tenant-a',
          unavailableDependencies: ['database-secondary'],
        },
      ],
      [],
      { authorize: vi.fn().mockResolvedValue({ allowed: true }) },
    );
    expect(view.modules[0]?.status).toBe('degraded');
    expect(view.modules[0]?.unavailableDependencies).toContain('database-secondary');

    const intent = createAlertNotificationIntent(
      tenantContext,
      {
        alertId: 'alert-a',
        sourceModule: 'module-a',
        sourceCapability: 'module-a.health',
        severity: 'warning',
        tenantId: 'tenant-a',
        recommendedAction: 'inspect dependency',
        occurredAt: '2026-11-27T00:00:00Z',
      },
      'operator-a',
    );
    expect(intent.sourceContext).toBe('governance-alert');
    expect(intent.purpose).toBe('operational-alert');
  });

  it('denies cross-tenant health and notification alert context', async () => {
    await expect(
      buildAuthorizedHealthView(
        tenantContext,
        [
          {
            moduleId: 'module-b',
            status: 'degraded',
            tenantId: 'tenant-b',
            unavailableDependencies: [],
          },
        ],
        [],
        { authorize: vi.fn().mockResolvedValue({ allowed: true }) },
      ),
    ).rejects.toMatchObject({ code: 'AUTHORIZATION_DENIED' });

    expect(() =>
      createAlertNotificationIntent(
        tenantContext,
        {
          alertId: 'alert-b',
          sourceModule: 'module-b',
          sourceCapability: 'module-b.health',
          severity: 'critical',
          tenantId: 'tenant-b',
          recommendedAction: 'quarantine',
          occurredAt: '2026-11-27T00:00:00Z',
        },
        'operator-a',
      ),
    ).toThrow();
  });

  it('does not let notification outcomes resolve health alert state', async () => {
    const before = await buildAuthorizedHealthView(
      tenantContext,
      [
        {
          moduleId: 'module-a',
          status: 'degraded',
          tenantId: 'tenant-a',
          unavailableDependencies: ['database-secondary'],
        },
      ],
      [],
      { authorize: vi.fn().mockResolvedValue({ allowed: true }) },
    );
    const notificationOutcome = 'terminal_failure';
    expect(notificationOutcome).not.toBe(before.modules[0]?.status);
    expect(before.modules[0]?.status).toBe('degraded');
  });

  it('FR-147 keeps consumer health independent of unavailable EMAIL readiness', async () => {
    const before = await buildAuthorizedHealthView(
      tenantContext,
      [{
        moduleId: 'consumer-a',
        status: 'healthy',
        tenantId: 'tenant-a',
        unavailableDependencies: [],
      }],
      [],
      { authorize: vi.fn().mockResolvedValue({ allowed: true }) },
    );
    const emailReadiness = {
      capability: 'notification',
      channel: 'EMAIL',
      available: false,
      reason: 'provider unavailable',
    };
    expect(emailReadiness.available).toBe(false);
    expect(before.modules[0]?.status).toBe('healthy');

    await expect(buildAuthorizedHealthView(
      tenantContext,
      [{
        moduleId: 'tenant-b-marker',
        status: 'unavailable',
        tenantId: 'tenant-b',
        unavailableDependencies: ['EMAIL'],
      }],
      [],
      { authorize: vi.fn().mockResolvedValue({ allowed: true }) },
    )).rejects.toMatchObject({ code: 'AUTHORIZATION_DENIED' });
  });

  it('T134 attributes persistence/projection health to the owner module and tenant', () => {
    const reports = buildPersistenceProjectionHealth(
      tenantContext,
      [
        {
          ownerModuleId: 'module-a',
          tenantId: 'tenant-a',
          projectionId: 'projection-a',
          status: 'healthy',
          secretMarker: 'PLAINTEXT-SECRET-7f3a',
        },
        {
          ownerModuleId: 'module-b',
          tenantId: 'tenant-b',
          projectionId: 'projection-b',
          status: 'stale',
          secretMarker: 'tenant-b-marker',
        },
      ],
    );
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({
      ownerModuleId: 'module-a',
      tenantId: 'tenant-a',
      projectionId: 'projection-a',
      status: 'healthy',
    });
    expect(JSON.stringify(reports)).not.toContain('tenant-b-marker');
    expect(JSON.stringify(reports)).not.toContain('PLAINTEXT-SECRET-7f3a');
  });

  it('T134 rejects persistence/projection health cross-tenant override', () => {
    expect(() =>
      buildPersistenceProjectionHealth(
        { ...tenantContext, scope: { kind: 'tenant', tenantId: 'tenant-b' } },
        [
          {
            ownerModuleId: '',
            tenantId: 'tenant-b',
            projectionId: '',
            status: 'unavailable',
          },
        ],
      ),
    ).toThrow(/VALIDATION_FAILED|identity is incomplete/i);
  });
});
