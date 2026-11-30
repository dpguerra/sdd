import { createServer } from 'node:net';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { bootstrap } from '../../src/main';
import { ValidationError } from '../../src/shared/application/errors/error-hierarchy';

const originalPort = process.env.PORT;
const originalPolicy = process.env.EVENT_DELIVERY_POLICY;
beforeEach(() => {
  process.env.EVENT_DELIVERY_POLICY =
    '{"maxAttempts":3,"initialBackoffMs":10,"maxBackoffMs":100,"reconciliationWindowMs":300000,"deadLetterRetentionMs":300000,"leaseDurationMs":60000,"confirmationTimeoutMs":5000,"leaseMarginMs":5000,"subscriberDeadLetterDestinations":{"module-placeholder":"events.module-placeholder.dead-letter"}}';
});

afterEach(() => {
  if (originalPort === undefined) {
    delete process.env.PORT;
  } else {
    process.env.PORT = originalPort;
  }
  if (originalPolicy === undefined) {
    delete process.env.EVENT_DELIVERY_POLICY;
  } else {
    process.env.EVENT_DELIVERY_POLICY = originalPolicy;
  }
});

it('starts the Fastify composition root and exposes no unregistered route', async () => {
  const reservation = createServer();
  await new Promise<void>((resolve, reject) => {
    reservation.once('error', reject);
    reservation.listen(0, '127.0.0.1', resolve);
  });
  const address = reservation.address();
  if (address === null || typeof address === 'string') {
    throw new ValidationError('Could not reserve a TCP port.');
  }
  const port = address.port;
  await new Promise<void>((resolve, reject) => {
    reservation.close((error) => (error ? reject(error) : resolve()));
  });
  process.env.PORT = String(port);
  const app = await bootstrap();
  try {
    const response = await fetch(`http://127.0.0.1:${port}/`);
    expect(response.status).toBe(404);
  } finally {
    await app.close();
  }
});

it('rejects invalid listening configuration before startup', async () => {
  process.env.PORT = 'invalid';
  await expect(bootstrap()).rejects.toThrow(ValidationError);
});

it('fails closed before startup when delivery policy is missing or invalid', async () => {
  delete process.env.EVENT_DELIVERY_POLICY;
  await expect(bootstrap()).rejects.toThrow(ValidationError);
  process.env.EVENT_DELIVERY_POLICY = '{"maxAttempts":0}';
  await expect(bootstrap()).rejects.toThrow(ValidationError);
});
