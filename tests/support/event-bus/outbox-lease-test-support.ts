import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';
import { PrismaClient } from '@prisma/client';
import { EventDeliveryPolicy } from '../../../src/contexts/event-bus/application/delivery-policy';

const { Client } = pg;

const baseConnectionString =
  process.env.PHASE3_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgres://postgres:phase3test@127.0.0.1:54329/platform_phase3';

const eventBusMigrations = {
  '001': 'migrations/event-bus/001-event-boundary.sql',
  '002': 'migrations/event-bus/002-outbox-publisher.sql',
  '003': 'migrations/event-bus/003-outbox-publisher-required.sql',
  '004': 'migrations/event-bus/004-publication-acceptances.sql',
  '005': 'migrations/event-bus/005-outbox-claim-lease.sql',
} as const;

export type EventBusMigration = keyof typeof eventBusMigrations;

export interface OutboxLeaseTestDatabase {
  readonly name: string;
  readonly url: string;
  readonly admin: InstanceType<typeof Client>;
  readonly client: InstanceType<typeof Client>;
  readonly prisma: PrismaClient;
  apply(migrations: readonly EventBusMigration[]): Promise<void>;
  close(): Promise<void>;
}

export async function createOutboxLeaseTestDatabase(applyClaimLeaseMigration = true): Promise<OutboxLeaseTestDatabase> {
  const admin = new Client({ connectionString: baseConnectionString });
  await admin.connect();
  const name = `outbox_lease_${randomUUID().replaceAll('-', '')}`;
  await admin.query(`CREATE DATABASE "${name}"`);
  const url = new URL(baseConnectionString);
  url.pathname = `/${name}`;
  const connectionString = url.toString();
  const client = new Client({ connectionString });
  await client.connect();
  const prisma = new PrismaClient({ datasources: { db: { url: connectionString } } });

  const database: OutboxLeaseTestDatabase = {
    name,
    url: connectionString,
    admin,
    client,
    prisma,
    async apply(migrations) {
      for (const migration of migrations) {
        const file = eventBusMigrations[migration];
        await client.query(readFileSync(resolve(file), 'utf8'));
      }
    },
    async close() {
      await prisma.$disconnect();
      await client.end();
      await admin.query(`DROP DATABASE "${name}"`);
      await admin.end();
    },
  };

  await database.apply(applyClaimLeaseMigration ? ['001', '002', '003', '005'] : ['001', '002', '003']);
  return database;
}

export function testEventDeliveryPolicy(maxAttempts: number): EventDeliveryPolicy & {
  readonly leaseDurationMs: number;
  readonly confirmationTimeoutMs: number;
  readonly leaseMarginMs: number;
} {
  return {
    maxAttempts,
    initialBackoffMs: 1,
    maxBackoffMs: 1,
    reconciliationWindowMs: 300000,
    deadLetterRetentionMs: 300000,
    subscriberDeadLetterDestinations: { 'platform.tenant': 'events.platform.tenant.dead-letter' },
    leaseDurationMs: 60000,
    confirmationTimeoutMs: 5000,
    leaseMarginMs: 5000,
  };
}

export function testEventDeliveryPolicyJson(maxAttempts: number): string {
  return JSON.stringify(testEventDeliveryPolicy(maxAttempts));
}
