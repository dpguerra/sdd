import { describe, expect, it } from 'vitest';
import { certifyNotificationAuthority } from '../../src/contexts/governance/application/notification-certification';

describe('T138 platform security evidence', () => {
  it('computes protected security evidence status', () => {
    expect(certifyNotificationAuthority({
      caseId: 'tenant-a',
      allowed: true,
      tenantMarker: 'tenant-a',
      providerSelectedByCaller: false,
      classificationDowngradeAttempt: false,
      unsafeActionContext: false,
      trackingSignal: false,
    })).toBe(true);
  });

  it('rejects secret-marker and prohibited security inputs', () => {
    expect(certifyNotificationAuthority({
      caseId: 'cross-tenant',
      allowed: false,
      tenantMarker: 'PLAINTEXT-SECRET-7f3a',
      providerSelectedByCaller: false,
      classificationDowngradeAttempt: false,
      unsafeActionContext: false,
      trackingSignal: false,
    })).toBe(false);
  });
});
