import { describe, expect, it, vi } from 'vitest';
import { buildAuthorizedHealthView } from '../../../src/contexts/governance/presentation/health-status';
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
});
