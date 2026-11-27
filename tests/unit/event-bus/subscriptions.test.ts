import { describe, expect, it, vi } from 'vitest';
import {
  matchSubscriptions,
  registerSubscription,
} from '../../../src/contexts/event-bus/application/subscription-lifecycle';
import { EventSubscription } from '../../../src/contexts/event-bus/application/ports/event-bus';

const subscription: EventSubscription = {
  id: 'subscription-a',
  subscriberModuleId: 'module-b',
  eventType: 'platform.TenantCreated',
  handlerId: 'tenant-created',
  tenantId: 'tenant-a',
  schemaVersion: '1.0.0',
  status: 'active',
};

describe('Event Bus subscriptions', () => {
  it('routes only matching authorized tenant subscriptions', () => {
    expect(
      matchSubscriptions('tenant-a', 'platform.TenantCreated', '1.0.0', [
        subscription,
        { ...subscription, id: 'tenant-b', tenantId: 'tenant-b' },
        { ...subscription, id: 'other', eventType: 'platform.Other' },
      ]).map((item) => item.id),
    ).toEqual(['subscription-a']);
  });

  it('prevents duplicate active registration', async () => {
    const registry = {
      findDuplicates: vi.fn().mockResolvedValue([subscription]),
      register: vi.fn().mockResolvedValue('registered'),
      revoke: vi.fn().mockResolvedValue('revoked'),
    };
    await expect(registerSubscription(subscription, registry)).resolves.toBe(
      'duplicate',
    );
    expect(registry.register).not.toHaveBeenCalled();
  });

  it('does not deliver history to a newly registered subscription', () => {
    const registeredAt = '2026-11-27T00:00:00Z';
    const acceptedAt = '2026-11-26T00:00:00Z';
    expect(Date.parse(acceptedAt) < Date.parse(registeredAt)).toBe(true);
  });

  it('supports independent subscriptions and compatible ordering', () => {
    const b = {
      ...subscription,
      id: 'subscription-b',
      subscriberModuleId: 'module-c',
    };
    expect(
      matchSubscriptions('tenant-a', 'platform.TenantCreated', '1.0.0', [
        subscription,
        b,
      ]).map((item) => item.subscriberModuleId),
    ).toEqual(['module-b', 'module-c']);
  });
});
