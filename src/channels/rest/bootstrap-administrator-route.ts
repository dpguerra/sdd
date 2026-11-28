import { createHmac, randomUUID } from 'node:crypto';
import { NestFastifyApplication } from '@nestjs/platform-fastify';
import bcrypt from 'bcryptjs';
import { bootstrapTenantAdmin, InitialAdminBootstrapPort } from '../../contexts/identity-access/application/bootstrap-tenant-admin';
import { createPlatformOperatorAuthorization } from '../../contexts/identity-access/application/platform-operator-policy';
import { PlatformTokenVerifierPort } from '../../contexts/identity-access/application/ports/platform-token-verifier';
import { SessionStatusPort } from '../../contexts/identity-access/contracts/session-status';
import {
  AuthenticationError,
  AuthorizationError,
  BusinessRuleError,
  ValidationError,
} from '../../shared/application/errors/error-hierarchy';

export function registerBootstrapAdministratorRoute(
  app: NestFastifyApplication,
  dependencies: {
    readonly repository: InitialAdminBootstrapPort;
    readonly sessions: SessionStatusPort;
    readonly tokens: PlatformTokenVerifierPort;
    readonly fingerprintKey: string;
  },
): void {
  app.getHttpAdapter().getInstance().post<{
    Params: { tenantId: string };
  }>('/v1/platform/tenants/:tenantId/bootstrap-administrator', async (request, reply) => {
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
        typeof body !== 'object' || body === null || Array.isArray(body) ||
        !('email' in body) || typeof body.email !== 'string' ||
        !('password' in body) || typeof body.password !== 'string' ||
        !('displayName' in body) || typeof body.displayName !== 'string' ||
        Object.keys(body).some((key) => !['email', 'password', 'displayName'].includes(key))
      ) {
        throw new ValidationError('Invalid initial administrator input.');
      }
      const key = request.headers['idempotency-key'];
      if (typeof key !== 'string' || key.trim().length === 0 || key.length > 255) {
        throw new ValidationError('Idempotency key is required.');
      }
      const fingerprint = createHmac('sha256', dependencies.fingerprintKey)
        .update('bootstrapTenantAdministrator\0')
        .update(JSON.stringify({
          tenantId: request.params.tenantId,
          email: body.email,
          password: body.password,
          displayName: body.displayName,
        }))
        .digest('hex');
      const user = await bootstrapTenantAdmin(
        { principal, scope: { kind: 'platform' }, correlationId },
        { tenantId: request.params.tenantId, email: body.email, password: body.password, displayName: body.displayName },
        {
          sessions: dependencies.sessions,
          authorization: createPlatformOperatorAuthorization(principal),
          inputValidator: {
            async validate(input) {
              if (
                !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email) ||
                input.password.length === 0 || bcrypt.truncates(input.password) ||
                input.displayName.trim().length === 0 || input.displayName.length > 200
              ) throw new ValidationError('Invalid initial administrator input.');
            },
          },
          passwordHasher: { async hash(password) { return bcrypt.hash(password, await bcrypt.genSalt()); } },
          identity: { newUserId: randomUUID },
          clock: { now: () => new Date().toISOString() },
          roles: { async tenantAdminRoleId() { return 'tenant_admin'; } },
          repository: dependencies.repository,
          idempotency: { key, fingerprint },
        },
      );
      reply.header('ETag', '"1"');
      return reply.status(201).send({
        id: user.id,
        tenantId: user.tenantId,
        email: user.email,
        displayName: user.displayName,
        roles: ['tenant_admin'],
        status: user.status,
        createdAt: user.createdAt,
        lastLoginAt: user.lastLoginAt,
        version: 1,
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
        status = 422;
        code = 'validation_failed';
      } else if (error instanceof BusinessRuleError) {
        status = error.code === 'TENANT_NOT_FOUND' ? 404 : 409;
        code = error.code === 'TENANT_NOT_FOUND'
          ? 'resource_not_found'
          : error.code === 'IDEMPOTENCY_CONFLICT' ? 'idempotency_key_reused' : 'conflict';
      } else {
        status = 503;
        code = 'dependency_unavailable';
        app.getHttpAdapter().getInstance().log.error(
          { correlationId, errorType: error instanceof Error ? error.name : 'UnknownFailure' },
          'Administrator bootstrap failed',
        );
      }
      return reply.status(status).type('application/problem+json').send({
        type: 'about:blank', title: code, status, code, correlationId,
      });
    }
  });
}
