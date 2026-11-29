import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Module, Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Prisma, PrismaClient } from '@prisma/client';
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
import { EventRegistry } from './contexts/event-bus/application/event-registry';
import { defineEventContract } from './contexts/event-bus/domain/event-contract';
import { PostgresEventPublication } from './contexts/event-bus/infrastructure/persistence/postgres-event-publication';
import { PostgresOutboxAdapter } from './contexts/event-bus/infrastructure/persistence/outbox-inbox-adapters';
import { OutboxRelay } from './contexts/event-bus/infrastructure/adapters/outbox-relay';
import { RabbitMqEventBusAdapter, integrationEventExchange, integrationEventDeadLetterExchange } from './contexts/event-bus/infrastructure/adapters/rabbitmq-event-bus-adapter';
import { PostgresTenantLifecycle } from './contexts/tenant/infrastructure/postgres-tenant-lifecycle';
import { PostgresTenantRepository } from './contexts/tenant/infrastructure/postgres-tenant-repository';
import { PostgresSessionStatus } from './contexts/identity-access/infrastructure/postgres-session-status';
import { PostgresIdentityBootstrap } from './contexts/identity-access/infrastructure/postgres-identity-bootstrap';
import { PostgresIdentityRepository } from './contexts/identity-access/infrastructure/postgres-identity-repository';
import { PostgresAuthenticationSession } from './contexts/identity-access/infrastructure/postgres-authentication-session';
import { PlatformTokenVerifier } from './contexts/identity-access/infrastructure/platform-token-verifier';
import { TenantTokenIssuer, TenantTokenVerifier, tenantSigningKey } from './contexts/identity-access/infrastructure/tenant-token-verifier';
import { PostgresAuditWriter } from './contexts/audit/infrastructure/postgres-audit-writer';
import { registerTenantRoutes } from './channels/rest/tenant-routes';
import { registerBootstrapAdministratorRoute } from './channels/rest/bootstrap-administrator-route';
import { registerTenantUserRoutes } from './channels/rest/tenant-user-routes';
import { registerTenantSessionRoutes } from './channels/rest/tenant-session-routes';
import { registerPublishTenantEventRoute } from './channels/rest/publish-tenant-event-route';
import { AuthenticationAuditEffects } from './contexts/identity-access/application/session-lifecycle';
import { RoleReplacementAuditEffects } from './contexts/identity-access/application/ports/identity-repository';

@Module({})
class PlatformRootModule {}

export async function bootstrap(): Promise<NestFastifyApplication> {
  const settings = resolveRuntimeSettings(process.env);
  const deliveryPolicy = parseEventDeliveryPolicy(process.env.EVENT_DELIVERY_POLICY);
  const rabbitUrl = process.env.RABBITMQ_URL;
  if (!rabbitUrl?.trim()) throw new ValidationError('RABBITMQ_URL is required.');
  const eventRegistry = new EventRegistry();
  eventRegistry.register(
    defineEventContract('platform.TenantCreated', '1.0.0', 'platform.tenant'),
    'specs/001-platform-core-foundation/contracts/integration-events-v1.yaml',
    ['1.0.0'],
  );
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
  const relay = new OutboxRelay(
    new PostgresOutboxAdapter(prisma),
    new RabbitMqEventBusAdapter(rabbitUrl, {
      exchange: integrationEventExchange,
      deadLetterExchange: integrationEventDeadLetterExchange,
      subscribers: [],
    }, deliveryPolicy),
    deliveryPolicy,
  );
  const lifecycle = new PostgresTenantLifecycle(prisma, (transaction) => {
    const audit = new PostgresAuditWriter(transaction);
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
      },
    };
  });
  const repository = new PostgresTenantRepository(prisma);
  const authenticationAudit = (connection: PrismaClient | Prisma.TransactionClient): AuthenticationAuditEffects => {
    const audit = new PostgresAuditWriter(connection);
    return {
      async recordAuthentication(event) {
        await audit.append({
          eventId: randomUUID(), occurredAt: event.occurredAt,
          actorType: event.principalId === null ? 'anonymous' : 'user',
          actorId: event.principalId ?? 'anonymous',
          action: `authentication.${event.action}.${event.outcome}`,
          targetType: 'session', targetId: event.sessionId ?? 'unknown',
          correlationId: event.correlationId,
          scope: event.tenantId === null ? { kind: 'platform' } : { kind: 'tenant', tenantId: event.tenantId },
          outcome: event.outcome,
          reason: event.outcome === 'denied' ? 'authentication_denied' : null,
        });
      },
    };
  };
  const sessions = new PostgresSessionStatus(prisma, authenticationAudit);
  const tokens = new PlatformTokenVerifier(settings.platformJwtSigningKey);
  const roleAudit = (connection: PrismaClient | Prisma.TransactionClient): RoleReplacementAuditEffects => {
    const audit = new PostgresAuditWriter(connection);
    return {
      async recordRoleReplacement(event) {
        await audit.append({
          eventId: randomUUID(), occurredAt: event.occurredAt,
          actorType: event.actorId === null ? 'anonymous' : 'user',
          actorId: event.actorId ?? 'anonymous',
          action: `identity.role.replace.${event.outcome}`,
          targetType: 'user', targetId: event.targetId,
          correlationId: event.correlationId,
          scope: event.tenantId === null ? { kind: 'platform' } : { kind: 'tenant', tenantId: event.tenantId },
          outcome: event.outcome, reason: event.reason,
        });
      },
    };
  };
  const identityRepository = new PostgresIdentityRepository(prisma, roleAudit);
  const tenantTokens = new TenantTokenVerifier(tenantSigningKey(settings.platformJwtSigningKey), prisma);
  const tenantTokenIssuer = new TenantTokenIssuer(tenantSigningKey(settings.platformJwtSigningKey));
  const authenticationSessions = new PostgresAuthenticationSession(prisma, authenticationAudit);
  const identityBootstrap = new PostgresIdentityBootstrap(prisma, (transaction) => {
    const audit = new PostgresAuditWriter(transaction);
    return {
      async recordBootstrap(commit) {
        await audit.append({
          eventId: randomUUID(),
          occurredAt: commit.user.createdAt,
          actorType: 'platform_operator',
          actorId: commit.assignment.assignedBy,
          action: 'tenant_admin.bootstrap',
          targetType: 'user',
          targetId: commit.user.id,
          correlationId: commit.correlationId,
          scope: { kind: 'tenant', tenantId: commit.user.tenantId },
          outcome: 'accepted',
        });
      },
    };
  });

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
      { provide: PostgresIdentityBootstrap, useValue: identityBootstrap },
      { provide: PostgresIdentityRepository, useValue: identityRepository },
      { provide: TenantTokenVerifier, useValue: tenantTokens },
      { provide: TenantTokenIssuer, useValue: tenantTokenIssuer },
      { provide: PostgresAuthenticationSession, useValue: authenticationSessions },
    ],
  })
  class IdentityContextModule {}

  @Module({
    providers: [
      { provide: EventRegistry, useValue: eventRegistry },
      { provide: OutboxRelay, useValue: relay },
    ],
  })
  class EventBusContextModule {}

  @Module({
    providers: [{
      provide: 'PRISMA_SHUTDOWN',
      useValue: { async onModuleDestroy() { await relay.stop(); await prisma.$disconnect(); } },
    }],
  })
  class DatabaseLifecycleModule {}

  const contexts = registerContexts<Type<unknown>>([
    { name: 'tenant', module: TenantContextModule },
    { name: 'identity', module: IdentityContextModule },
    { name: 'event-bus', module: EventBusContextModule },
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
    registerBootstrapAdministratorRoute(app, {
      repository: identityBootstrap,
      sessions,
      tokens,
      fingerprintKey: settings.platformJwtSigningKey,
    });
    registerTenantUserRoutes(app, {
      repository: identityRepository,
      lifecycle: identityRepository,
      sessions,
      tokens: tenantTokens,
      fingerprintKey: settings.platformJwtSigningKey,
      roleAudit: roleAudit(prisma),
    });
    registerPublishTenantEventRoute(app, {
      tokens: tenantTokens,
      registry: eventRegistry,
      unitOfWork: new PostgresEventPublication(prisma),
      fingerprintKey: settings.platformJwtSigningKey,
    });
    registerTenantSessionRoutes(app, {
      tenantIsActive: async (tenantId) => {
        const tenant = await repository.findInTenantScope({ kind: 'tenant', tenantId });
        return tenant?.status === 'active';
      },
      repository: identityRepository,
      sessions: authenticationSessions,
      tokens: tenantTokenIssuer,
      refreshVerifier: tenantTokens,
      refreshSessions: authenticationSessions,
      accessVerifier: tenantTokens,
      revoker: sessions,
      audit: authenticationAudit(prisma),
      fingerprintKey: settings.platformJwtSigningKey,
    });
    app.enableShutdownHooks();
    await app.listen(Number(rawPort), '0.0.0.0');
    relay.start();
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
