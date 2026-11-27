import { describe, expect, it } from 'vitest';
import { certifyNotificationPrivateState } from '../../../src/contexts/notification/application/notification-operations';

describe('T150 Notification private-state certification', () => {
  it('computes protected private-state evidence and defers AES-256 truthfully', () => {
    expect(certifyNotificationPrivateState({
      intentId: 'intent-a',
      tenantId: 'tenant-a',
      scopeType: 'tenant',
      classification: 'internal',
      destinationRef: 'opaque:principal-a',
      status: 'accepted',
      aes256EvidenceDeferred: true,
      secretMarker: null,
    })).toBe(false);
  });

  it('rejects secret-bearing or incomplete private-state evidence', () => {
    expect(() => certifyNotificationPrivateState({
      intentId: 'intent-a',
      tenantId: 'tenant-a',
      scopeType: 'tenant',
      classification: 'internal',
      destinationRef: null,
      status: 'accepted',
      aes256EvidenceDeferred: false,
      secretMarker: 'PLAINTEXT-SECRET-7f3a',
    })).toThrow(/secret-bearing|VALIDATION_FAILED/i);
  });
});
