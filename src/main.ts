import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Module, Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PrismaClient } from '@prisma/client';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import {
  registerContexts,
  resolveRuntimeSettings,
} from './shared/application/composition/register-contexts';
import { ValidationError } from './shared/application/errors/error-hierarchy';
import { parseEventDeliveryPolicy } from './contexts/event-bus/application/delivery-policy';
import { PostgresTenantLifecycle } from './contexts/tenant/infrastructure/postgres-tenant-lifecycle';
import { PostgresTenantRepository } from './contexts/tenant/infrastructure/postgres-tenant-repository';
import { PostgresSessionStatus } from './contexts/identity-access/infrastructure/postgres-session-status';
import { PlatformTokenVerifier } from './contexts/identity-access/infrastructure/platform-token-verifier';
import { PostgresAuditWriter } from './contexts/audit/infrastructure/postgres-audit-writer';
import { PostgresOutboxAdapter } from './contexts/event-bus/infrastructure/persistence/outbox-inbox-adapters';
import { registerTenantRoutes } from './channels/rest/tenant-routes';

@Module({})
class PlatformRootModule {}

export async function bootstrap(): Promise<NestFastifyApplication> {
  const settings = resolveRuntimeSettings(process.env);
  parseEventDeliveryPolicy(process.env.EVENT_DELIVERY_POLICY);
  const rawPort = process.env.PORT ?? '3000';
  if (
    !/^\d+$/.test(rawPort) ||
    Number(rawPort) < 1 ||
    Number(rawPort) > 65535
  ) {
    throw new ValidationError('PORT must be an integer between 1 and 65535.');
  }

  const prisma = new PrismaClient({
    datasources: { db: { url: settings.databaseUrl } },
  });
  await prisma.$connect();
  const lifecycle = new PostgresTenantLifecycle(prisma, (transaction) => {
    const audit = new PostgresAuditWriter(transaction);
    const outbox = new PostgresOutboxAdapter(transaction);
    return {
      async recordCreation(command, tenant) {
        await audit.append({
          eventId: randomUUID(),
          occurredAt: tenant.createdAt,
          actorType: 'platform_operator',
          actorId: command.actorId,
          action: 'tenant.create',
          targetType: 'tenant',
          targetId: tenant.id,
          correlationId: command.correlationId,
          scope: { kind: 'platform' },
          outcome: 'accepted',
        });
        const eventId = randomUUID();
        await outbox.append({
          id: randomUUID(),
          eventId,
          tenantId: tenant.id,
          createdAt: tenant.createdAt,
          status: 'pending',
          attemptCount: 0,
          publishedAt: null,
          publisherModuleId: 'platform.tenant',
          payload: {
            event_id: eventId,
            aggregate_id: tenant.id,
            tenant_id: tenant.id,
            timestamp: tenant.createdAt,
            event_type: 'platform.TenantCreated',
            schema_version: '1.0.0',
            source_module: 'platform.tenant',
            data: { tenant_id: tenant.id },
            metadata: { correlation_id: command.correlationId },
          },
        });
      },
    };
  });
  const repository = new PostgresTenantRepository(prisma);
  const sessions = new PostgresSessionStatus(prisma);
  const tokens = new PlatformTokenVerifier(settings.platformJwtSigningKey);

  @Module({
    providers: [
      { provide: PostgresTenantLifecycle, useValue: lifecycle },
      { provide: PostgresTenantRepository, useValue: repository },
    ],
  })
  class TenantContextModule {}

  @Module({
    providers: [
      { provide: PostgresSessionStatus, useValue: sessions },
      { provide: PlatformTokenVerifier, useValue: tokens },
    ],
  })
  class IdentityContextModule {}

  @Module({
    providers: [{
      provide: 'PRISMA_SHUTDOWN',
      useValue: { onModuleDestroy: () => prisma.$disconnect() },
    }],
  })
  class DatabaseLifecycleModule {}

  const contexts = registerContexts<Type<unknown>>([
    { name: 'tenant', module: TenantContextModule },
    { name: 'identity', module: IdentityContextModule },
    { name: 'database-lifecycle', module: DatabaseLifecycleModule },
  ]);
  try {
    const app = await NestFactory.create<NestFastifyApplication>(
      {
        module: PlatformRootModule,
        imports: contexts.map((context) => context.module),
      },
      new FastifyAdapter(),
    );
    registerTenantRoutes(app, {
      lifecycle,
      provisioning: lifecycle,
      sessions,
      tokens,
    });
    await app.listen(Number(rawPort), '0.0.0.0');
    return app;
  } catch (error: unknown) {
    await prisma.$disconnect();
    throw error;
  }
}

if (require.main === module) {
  void bootstrap().catch((error: unknown) => {
    const code =
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      typeof error.code === 'string' &&
      /^[A-Z0-9_]{1,64}$/.test(error.code)
        ? error.code
        : error instanceof Error
          ? error.name
          : 'UnknownFailure';
    console.error('Platform bootstrap failed:', code);
    process.exitCode = 1;
  });
}
