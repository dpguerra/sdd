import { describe, expect, it } from 'vitest';
import { certifyNotificationLifecycle } from '../../../src/contexts/governance/application/notification-certification';

describe('T149 notification lifecycle gate', () => {
  it('certifies provider-neutral lifecycle fact separation', () => {
    expect(certifyNotificationLifecycle({
      accepted: true,
      queued: true,
      submitted: true,
      acceptedByProvider: false,
      delivered: false,
      unknown: true,
      humanReceiptClaim: false,
      businessActionMutation: false,
    })).toBe(true);
  });

  it('rejects human receipt or business action mutation claims', () => {
    expect(() => certifyNotificationLifecycle({
      accepted: true,
      queued: true,
      submitted: true,
      acceptedByProvider: true,
      delivered: false,
      unknown: false,
      humanReceiptClaim: true,
      businessActionMutation: true,
    })).toThrow(/overstates authority|receipt/i);
  });
});
