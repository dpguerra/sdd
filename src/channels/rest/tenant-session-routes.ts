import { createHmac, randomUUID } from 'node:crypto';
import { NestFastifyApplication } from '@nestjs/platform-fastify';
import bcrypt from 'bcryptjs';
import {
  authenticateUser,
  AuthenticationSessionStore,
  TenantTokenIssuerPort,
} from '../../contexts/identity-access/application/authenticate-user';
import { IdentityRepository } from '../../contexts/identity-access/application/ports/identity-repository';
import {
  AuthenticationError,
  BusinessRuleError,
  ValidationError,
} from '../../shared/application/errors/error-hierarchy';

export function registerTenantSessionRoutes(
  app: NestFastifyApplication,
  dependencies: {
    readonly tenantIsActive: (tenantId: string) => Promise<boolean>;
    readonly repository: IdentityRepository;
    readonly sessions: AuthenticationSessionStore;
    readonly tokens: TenantTokenIssuerPort;
    readonly fingerprintKey: string;
  },
): void {
  app.getHttpAdapter().getInstance().post('/v1/auth/sessions', async (request, reply) => {
    const suppliedCorrelationId = request.headers['x-correlation-id'];
    const correlationId =
      typeof suppliedCorrelationId === 'string' &&
      suppliedCorrelationId.length > 0 && suppliedCorrelationId.length <= 128 &&
      /^[\x21-\x7e]+$/.test(suppliedCorrelationId)
        ? suppliedCorrelationId : randomUUID();
    reply.header('X-Correlation-Id', correlationId);
    try {
      if (suppliedCorrelationId !== undefined && suppliedCorrelationId !== correlationId) {
        throw new ValidationError('Invalid correlation identifier.');
      }
      const body: unknown = request.body;
      if (
        typeof body !== 'object' || body === null || Array.isArray(body) ||
        !('tenantId' in body) || typeof body.tenantId !== 'string' || !body.tenantId.trim() ||
        !('email' in body) || typeof body.email !== 'string' ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email) || body.email.length > 254 ||
        !('password' in body) || typeof body.password !== 'string' ||
        body.password.length === 0 || bcrypt.truncates(body.password) ||
        Object.keys(body).some((key) => !['tenantId', 'email', 'password'].includes(key))
      ) throw new ValidationError('Invalid sign-in input.');
      const key = request.headers['idempotency-key'];
      if (typeof key !== 'string' || !key.trim() || key.length > 255) {
        throw new ValidationError('Idempotency key is required.');
      }
      const fingerprint = createHmac('sha256', dependencies.fingerprintKey)
        .update('createTenantSession\0')
        .update(JSON.stringify({ tenantId: body.tenantId, email: body.email, password: body.password }))
        .digest('hex');
      const result = await authenticateUser({
        tenantId: body.tenantId, email: body.email, password: body.password,
        sessionId: randomUUID(), idempotencyKey: key, fingerprint,
      }, {
        tenantIsActive: dependencies.tenantIsActive,
        repository: dependencies.repository,
        sessions: dependencies.sessions,
        verifyPassword: (password, hash) => bcrypt.compare(password, hash),
        tokens: dependencies.tokens,
        clock: { now: () => new Date() },
      });
      const expires = new Date((result.issuedAt + 604800) * 1000).toUTCString();
      reply.header(
        'Set-Cookie',
        `refreshToken=${result.refreshToken}; Path=/v1/auth/tokens/refresh; Expires=${expires}; HttpOnly; Secure; SameSite=Strict`,
      );
      return reply.status(201).send({
        accessToken: result.accessToken, tokenType: 'Bearer', expiresIn: 900,
        tenantId: body.tenantId, userId: result.userId, roles: result.roles,
      });
    } catch (error: unknown) {
      let status: number;
      let code: string;
      if (error instanceof AuthenticationError) {
        status = 401; code = 'invalid_credentials';
      } else if (error instanceof ValidationError) {
        status = 422; code = 'validation_failed';
      } else if (error instanceof BusinessRuleError && error.code === 'IDEMPOTENCY_CONFLICT') {
        status = 409; code = 'idempotency_key_reused';
      } else {
        status = 503; code = 'dependency_unavailable';
        app.getHttpAdapter().getInstance().log.error(
          { correlationId, errorType: error instanceof Error ? error.name : 'UnknownFailure' },
          'Tenant sign-in failed',
        );
      }
      return reply.status(status).type('application/problem+json').send({
        type: 'about:blank', title: code, status, code, correlationId,
      });
    }
  });
}
