import { randomUUID } from 'node:crypto';
import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { EventRegistry } from '../../contexts/event-bus/application/event-registry';
import {
  EventPublicationUnitOfWork,
  publishTenantEvent,
} from '../../contexts/event-bus/application/publish-tenant-event';
import { TenantTokenVerifierPort } from '../../contexts/identity-access/application/ports/tenant-token-verifier';
import {
  AuthenticationError,
  AuthorizationError,
  BusinessRuleError,
  InfrastructureError,
  ValidationError,
} from '../../shared/application/errors/error-hierarchy';

export function registerPublishTenantEventRoute(
  app: NestFastifyApplication,
  dependencies: {
    readonly tokens: TenantTokenVerifierPort;
    readonly registry: EventRegistry;
    readonly unitOfWork: EventPublicationUnitOfWork;
    readonly fingerprintKey: string;
  },
): void {
  app
    .getHttpAdapter()
    .getInstance()
    .post<{ Params: { tenantId: string } }>(
      '/v1/tenants/:tenantId/events',
      async (request, reply) => {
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
          const principal = await dependencies.tokens.verify(
            request.headers.authorization,
          );
          if (
            suppliedCorrelationId !== undefined &&
            suppliedCorrelationId !== correlationId
          ) {
            throw new ValidationError('Invalid correlation identifier.');
          }
          const key = request.headers['idempotency-key'];
          if (typeof key !== 'string')
            throw new ValidationError('Idempotency key is required.');
          const acceptance = await publishTenantEvent(
            {
              principal,
              tenantId: request.params.tenantId,
              idempotencyKey: key,
              body: request.body,
            },
            dependencies,
          );
          return reply.status(202).send(acceptance);
        } catch (error: unknown) {
          let status: number;
          let code: string;
          if (error instanceof AuthenticationError) {
            status = 401;
            code = 'authentication_required';
          } else if (error instanceof AuthorizationError) {
            status = 403;
            code =
              error.code === 'TENANT_CONTEXT_MISMATCH'
                ? 'tenant_context_mismatch'
                : 'authorization_denied';
          } else if (error instanceof ValidationError) {
            status = 422;
            code =
              error.code === 'EVENT_SCHEMA_INVALID'
                ? 'event_schema_invalid'
                : 'validation_failed';
          } else if (error instanceof BusinessRuleError) {
            status = 409;
            code =
              error.code === 'IDEMPOTENCY_CONFLICT'
                ? 'idempotency_key_reused'
                : 'conflict';
          } else {
            status = error instanceof InfrastructureError ? 503 : 500;
            code =
              error instanceof InfrastructureError
                ? 'dependency_unavailable'
                : 'unexpected_platform_error';
            app
              .getHttpAdapter()
              .getInstance()
              .log.error(
                {
                  correlationId,
                  errorType:
                    error instanceof Error ? error.name : 'UnknownFailure',
                },
                'Event publication failed',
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
      },
    );
}
