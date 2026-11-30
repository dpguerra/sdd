import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { parseEventDeliveryPolicy } from '../../../src/contexts/event-bus/application/delivery-policy';

it('publishes an accepted EVENT_DELIVERY_POLICY example', () => {
  const example = readFileSync(resolve('.env.example'), 'utf8');
  const match = example.match(/^\s*EVENT_DELIVERY_POLICY\s*=\s*(.*?)\s*$/m);
  expect(match?.[1]).toBeDefined();
  let value = match![1]!.trim();
  if (value.startsWith('"') && value.endsWith('"')) {
    try {
      const decoded: unknown = JSON.parse(value);
      value = typeof decoded === 'string' ? decoded : value.slice(1, -1);
    } catch {
      value = value.slice(1, -1);
    }
  } else if (value.startsWith("'") && value.endsWith("'")) {
    value = value.slice(1, -1);
  }
  expect(parseEventDeliveryPolicy(value)).toMatchObject({
    leaseDurationMs: expect.any(Number),
    confirmationTimeoutMs: expect.any(Number),
    leaseMarginMs: expect.any(Number),
  });
});
