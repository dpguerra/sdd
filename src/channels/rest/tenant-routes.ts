import { randomUUID } from 'node:crypto';
import { NestFastifyApplication } from '@nestjs/platform-fastify';
import {
  provisionTenant,
  TenantLifecyclePort,
} from '../../contexts/tenant/application/tenant-lifecycle';
import { TenantProvisioningUnitOfWork } from '../../contexts/tenant/application/ports/tenant-provisioning-unit-of-work';
import { SessionStatusPort } from '../../contexts/identity-access/contracts/session-status';
import { createPlatformOperatorAuthorization } from '../../contexts/identity-access/application/platform-operator-policy';
import { PlatformTokenVerifierPort } from '../../contexts/identity-access/application/ports/platform-token-verifier';
import {
  AuthenticationError,
  AuthorizationError,
  BusinessRuleError,
  InfrastructureError,
  ValidationError,
} from '../../shared/application/errors/error-hierarchy';

export function registerTenantRoutes(
  app: NestFastifyApplication,
  dependencies: {
    readonly lifecycle: TenantLifecyclePort;
    readonly provisioning: TenantProvisioningUnitOfWork;
    readonly sessions: SessionStatusPort;
    readonly tokens: PlatformTokenVerifierPort;
  },
): void {
  app.getHttpAdapter().getInstance().post('/v1/tenants', async (request, reply) => {
    const suppliedCorrelationId = request.headers['x-correlation-id'];
    const correlationId =
      typeof suppliedCorrelationId === 'string' &&
      suppliedCorrelationId.length > 0 &&
      suppliedCorrelationId.length <= 128 &&
      /^[\x21-\x7e]+$/.test(suppliedCorrelationId)
        ? suppliedCorrelationId
        : randomUUID();
    reply.header('X-Correlation-Id', correlationId);
    try {
      const principal = dependencies.tokens.verify(request.headers.authorization);
      if (suppliedCorrelationId !== undefined && suppliedCorrelationId !== correlationId) {
        throw new ValidationError('Invalid correlation identifier.');
      }
      const body: unknown = request.body;
      if (
        typeof body !== 'object' ||
        body === null ||
        Array.isArray(body) ||
        !('name' in body) ||
        typeof body.name !== 'string' ||
        !('slug' in body) ||
        typeof body.slug !== 'string' ||
        Object.keys(body).some((key) => !['name', 'slug', 'parentTenantId'].includes(key)) ||
        ('parentTenantId' in body && typeof body.parentTenantId !== 'string')
      ) {
        throw new ValidationError('Invalid tenant provisioning input.');
      }
      const key = request.headers['idempotency-key'];
      if (typeof key !== 'string') {
        throw new ValidationError('Idempotency key is required.');
      }
      const context = {
        principal,
        scope: { kind: 'platform' as const },
        correlationId,
      };
      const tenant = await provisionTenant(
        context,
        {
          name: body.name,
          slug: body.slug,
          parentTenantId: 'parentTenantId' in body && typeof body.parentTenantId === 'string'
            ? body.parentTenantId
            : null,
        },
        key,
        {
          sessions: dependencies.sessions,
          provisioning: dependencies.provisioning,
          lifecycle: dependencies.lifecycle,
          clock: { now: () => new Date().toISOString() },
          authorization: createPlatformOperatorAuthorization(principal),
        },
      );
      const current = await dependencies.lifecycle.find(context.scope, tenant.id);
      if (current === null || !/^"\d+"$/.test(current.version)) {
        throw new InfrastructureError('Tenant version could not be resolved.');
      }
      reply.header('ETag', current.version);
      return reply.status(201).send({
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        status: tenant.status,
        parentTenantId: tenant.parentTenantId,
        createdAt: tenant.createdAt,
        updatedAt: tenant.updatedAt,
        version: Number(current.version.slice(1, -1)),
      });
    } catch (error: unknown) {
      let status: number;
      let code: string;
      if (error instanceof AuthenticationError) {
        status = 401;
        code = 'authentication_required';
      } else if (error instanceof AuthorizationError) {
        status = 403;
        code = 'authorization_denied';
      } else if (error instanceof ValidationError) {
        status = 400;
        code = 'validation_failed';
      } else if (error instanceof BusinessRuleError) {
        status = 409;
        code = error.code === 'IDEMPOTENCY_KEY_REUSED' ? 'idempotency_key_reused' : 'conflict';
      } else {
        status = 503;
        code = 'dependency_unavailable';
        app.getHttpAdapter().getInstance().log.error(
          { correlationId, errorType: error instanceof Error ? error.name : 'UnknownFailure' },
          'Tenant provisioning failed',
        );
      }
      return reply.status(status).type('application/problem+json').send({
        type: 'about:blank',
        title: code,
        status,
        code,
        correlationId,
      });
    }
  });
}
