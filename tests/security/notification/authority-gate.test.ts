import { describe, expect, it } from 'vitest';
import { certifyNotificationAuthority } from '../../../src/contexts/governance/application/notification-certification';

describe('T148 notification authority gate', () => {
  it('allows authorized logical recipient resolution and tooling-neutral delivery', () => {
    expect(certifyNotificationAuthority({
      caseId: 'authorized-recipient',
      allowed: true,
      tenantMarker: 'tenant-a',
      providerSelectedByCaller: false,
      classificationDowngradeAttempt: false,
      unsafeActionContext: false,
      trackingSignal: false,
    })).toBe(true);
  });

  it('rejects provider override, cross-tenant and classification downgrade attempts', () => {
    expect(certifyNotificationAuthority({
      caseId: 'provider-override',
      allowed: false,
      tenantMarker: 'tenant-a',
      providerSelectedByCaller: true,
      classificationDowngradeAttempt: false,
      unsafeActionContext: false,
      trackingSignal: false,
    })).toBe(false);
    expect(certifyNotificationAuthority({
      caseId: 'cross-tenant',
      allowed: false,
      tenantMarker: 'tenant-b-marker',
      providerSelectedByCaller: false,
      classificationDowngradeAttempt: true,
      unsafeActionContext: true,
      trackingSignal: false,
    })).toBe(false);
  });
});
