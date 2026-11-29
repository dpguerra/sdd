import { createHmac, randomUUID } from 'node:crypto';
import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import bcrypt from 'bcryptjs';
import {
  authenticateUser,
  AuthenticationSessionStore,
  TenantTokenIssuerPort,
} from '../../contexts/identity-access/application/authenticate-user';
import { IdentityRepository } from '../../contexts/identity-access/application/ports/identity-repository';
import {
  logoutSession,
  AuthenticationAuditEffects,
  AuthenticationAuditEvent,
  RefreshSessionPort,
  RefreshTokenVerifierPort,
  TenantSessionRevocationPort,
} from '../../contexts/identity-access/application/session-lifecycle';
import { TenantTokenVerifierPort } from '../../contexts/identity-access/application/ports/tenant-token-verifier';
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
    readonly refreshVerifier: RefreshTokenVerifierPort;
    readonly refreshSessions: RefreshSessionPort;
    readonly accessVerifier: TenantTokenVerifierPort;
    readonly revoker: TenantSessionRevocationPort;
    readonly audit: AuthenticationAuditEffects;
    readonly fingerprintKey: string;
  },
): void {
  const auditParserFailure =
    (action: AuthenticationAuditEvent['action']) =>
    async (
      request: FastifyRequest,
      reply: FastifyReply,
      error: FastifyError,
    ): Promise<void> => {
      if (!error.code?.startsWith('FST_ERR_CTP_')) return;
      const supplied = request.headers['x-correlation-id'];
      const correlationId =
        typeof supplied === 'string' &&
        supplied.length > 0 &&
        supplied.length <= 128 &&
        /^[\x21-\x7e]+$/.test(supplied)
          ? supplied
          : randomUUID();
      reply.header('X-Correlation-Id', correlationId);
      await dependencies.audit.recordAuthentication({
        action,
        outcome: 'denied',
        tenantId: null,
        principalId: null,
        sessionId: null,
        correlationId,
        occurredAt: new Date().toISOString(),
      });
    };
  app
    .getHttpAdapter()
    .getInstance()
    .post(
      '/v1/auth/sessions',
      { onError: auditParserFailure('login') },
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
          if (
            suppliedCorrelationId !== undefined &&
            suppliedCorrelationId !== correlationId
          ) {
            throw new ValidationError('Invalid correlation identifier.');
          }
          const body: unknown = request.body;
          if (
            typeof body !== 'object' ||
            body === null ||
            Array.isArray(body) ||
            !('tenantId' in body) ||
            typeof body.tenantId !== 'string' ||
            !body.tenantId.trim() ||
            !('email' in body) ||
            typeof body.email !== 'string' ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email) ||
            body.email.length > 254 ||
            !('password' in body) ||
            typeof body.password !== 'string' ||
            body.password.length === 0 ||
            bcrypt.truncates(body.password) ||
            Object.keys(body).some(
              (key) => !['tenantId', 'email', 'password'].includes(key),
            )
          )
            throw new ValidationError('Invalid sign-in input.');
          const key = request.headers['idempotency-key'];
          if (typeof key !== 'string' || !key.trim() || key.length > 255) {
            throw new ValidationError('Idempotency key is required.');
          }
          const fingerprint = createHmac('sha256', dependencies.fingerprintKey)
            .update('createTenantSession\0')
            .update(
              JSON.stringify({
                tenantId: body.tenantId,
                email: body.email,
                password: body.password,
              }),
            )
            .digest('hex');
          const result = await authenticateUser(
            {
              tenantId: body.tenantId,
              email: body.email,
              password: body.password,
              sessionId: randomUUID(),
              idempotencyKey: key,
              fingerprint,
              correlationId,
            },
            {
              tenantIsActive: dependencies.tenantIsActive,
              repository: dependencies.repository,
              sessions: dependencies.sessions,
              verifyPassword: (password, hash) =>
                bcrypt.compare(password, hash),
              tokens: dependencies.tokens,
              clock: { now: () => new Date() },
            },
          );
          const expires = new Date(
            (result.issuedAt + 604800) * 1000,
          ).toUTCString();
          reply.header(
            'Set-Cookie',
            `refreshToken=${result.refreshToken}; Path=/v1/auth/tokens/refresh; Expires=${expires}; HttpOnly; Secure; SameSite=Strict`,
          );
          return reply.status(201).send({
            accessToken: result.accessToken,
            tokenType: 'Bearer',
            expiresIn: 900,
            tenantId: body.tenantId,
            userId: result.userId,
            roles: result.roles,
          });
        } catch (error: unknown) {
          let status: number;
          let code: string;
          if (
            error instanceof AuthenticationError ||
            error instanceof ValidationError
          ) {
            try {
              await dependencies.audit.recordAuthentication({
                action: 'login',
                outcome: 'denied',
                tenantId: null,
                principalId: null,
                sessionId: null,
                correlationId,
                occurredAt: new Date().toISOString(),
              });
            } catch (auditError: unknown) {
              app
                .getHttpAdapter()
                .getInstance()
                .log.error(
                  {
                    correlationId,
                    errorType:
                      auditError instanceof Error
                        ? auditError.name
                        : 'UnknownFailure',
                  },
                  'Failed to audit tenant sign-in denial',
                );
              return reply.status(503).type('application/problem+json').send({
                type: 'about:blank',
                title: 'dependency_unavailable',
                status: 503,
                code: 'dependency_unavailable',
                correlationId,
              });
            }
            status = error instanceof AuthenticationError ? 401 : 422;
            code =
              error instanceof AuthenticationError
                ? 'invalid_credentials'
                : 'validation_failed';
          } else if (
            error instanceof BusinessRuleError &&
            error.code === 'IDEMPOTENCY_CONFLICT'
          ) {
            status = 409;
            code = 'idempotency_key_reused';
          } else {
            status = 503;
            code = 'dependency_unavailable';
            app
              .getHttpAdapter()
              .getInstance()
              .log.error(
                {
                  correlationId,
                  errorType:
                    error instanceof Error ? error.name : 'UnknownFailure',
                },
                'Tenant sign-in failed',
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
  app
    .getHttpAdapter()
    .getInstance()
    .post(
      '/v1/auth/tokens/refresh',
      {
        onError: auditParserFailure('refresh'),
        onRequest(request, _reply, done) {
          if (
            (request.headers['content-length'] === '0' ||
              request.headers['content-length'] === undefined) &&
            request.headers['transfer-encoding'] === undefined
          ) {
            delete request.raw.headers['content-type'];
          }
          done();
        },
      },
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
          if (
            suppliedCorrelationId !== undefined &&
            suppliedCorrelationId !== correlationId
          ) {
            throw new ValidationError('Invalid correlation identifier.');
          }
          const key = request.headers['idempotency-key'];
          if (typeof key !== 'string' || !key.trim() || key.length > 255) {
            throw new ValidationError('Idempotency key is required.');
          }
          const cookies = (request.headers.cookie ?? '')
            .split(';')
            .map((part) => part.trim())
            .filter((part) => part.startsWith('refreshToken='));
          if (cookies.length !== 1)
            throw new AuthenticationError('A refresh cookie is required.');
          const token = cookies[0]?.slice('refreshToken='.length);
          if (!token)
            throw new AuthenticationError('A refresh cookie is required.');
          const claims = dependencies.refreshVerifier.verifyRefresh(token);
          const fingerprint = createHmac('sha256', dependencies.fingerprintKey)
            .update('refreshTenantSession\0')
            .update(token)
            .digest('hex');
          const result = await dependencies.refreshSessions.rotate({
            ...claims,
            idempotencyKey: key,
            fingerprint,
            issuedAt: Math.floor(Date.now() / 1000),
            correlationId,
          });
          if (result.outcome === 'invalid')
            throw new AuthenticationError(
              'The refresh token is no longer active.',
            );
          if (result.outcome === 'idempotency_conflict') {
            throw new BusinessRuleError(
              'Idempotency key was reused.',
              'IDEMPOTENCY_CONFLICT',
            );
          }
          const issued = dependencies.tokens.issue({
            userId: claims.principalId,
            tenantId: claims.tenantId,
            sessionId: claims.sessionId,
            issuedAt: result.issuedAt,
            roles: result.roles,
            generation: result.generation,
          });
          const expires = new Date(
            (result.issuedAt + 604800) * 1000,
          ).toUTCString();
          reply.header(
            'Set-Cookie',
            `refreshToken=${issued.refreshToken}; Path=/v1/auth/tokens/refresh; Expires=${expires}; HttpOnly; Secure; SameSite=Strict`,
          );
          return reply.status(200).send({
            accessToken: issued.accessToken,
            tokenType: 'Bearer',
            expiresIn: 900,
            tenantId: claims.tenantId,
            userId: claims.principalId,
            roles: result.roles,
          });
        } catch (error: unknown) {
          let status: number;
          let code: string;
          if (
            error instanceof AuthenticationError ||
            error instanceof ValidationError ||
            (error instanceof BusinessRuleError &&
              error.code === 'IDEMPOTENCY_CONFLICT')
          ) {
            try {
              await dependencies.audit.recordAuthentication({
                action: 'refresh',
                outcome: 'denied',
                tenantId: null,
                principalId: null,
                sessionId: null,
                correlationId,
                occurredAt: new Date().toISOString(),
              });
            } catch (auditError: unknown) {
              app
                .getHttpAdapter()
                .getInstance()
                .log.error(
                  {
                    correlationId,
                    errorType:
                      auditError instanceof Error
                        ? auditError.name
                        : 'UnknownFailure',
                  },
                  'Failed to audit tenant refresh denial',
                );
              return reply.status(503).type('application/problem+json').send({
                type: 'about:blank',
                title: 'dependency_unavailable',
                status: 503,
                code: 'dependency_unavailable',
                correlationId,
              });
            }
            if (error instanceof BusinessRuleError) {
              status = 409;
              code = 'idempotency_key_reused';
            } else {
              status = error instanceof AuthenticationError ? 401 : 422;
              code =
                error instanceof AuthenticationError
                  ? 'invalid_credentials'
                  : 'validation_failed';
            }
          } else {
            status = 503;
            code = 'dependency_unavailable';
            app
              .getHttpAdapter()
              .getInstance()
              .log.error(
                {
                  correlationId,
                  errorType:
                    error instanceof Error ? error.name : 'UnknownFailure',
                },
                'Tenant refresh failed',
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
  app
    .getHttpAdapter()
    .getInstance()
    .delete(
      '/v1/auth/sessions/current',
      {
        onError: auditParserFailure('logout'),
        onRequest(request, _reply, done) {
          if (
            (request.headers['content-length'] === '0' ||
              request.headers['content-length'] === undefined) &&
            request.headers['transfer-encoding'] === undefined
          ) {
            delete request.raw.headers['content-type'];
          }
          done();
        },
      },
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
          if (
            suppliedCorrelationId !== undefined &&
            suppliedCorrelationId !== correlationId
          ) {
            throw new ValidationError('Invalid correlation identifier.');
          }
          const principal = await dependencies.accessVerifier.verify(
            request.headers.authorization,
          );
          await logoutSession(principal.sessionId, principal.principalId, {
            async revokeSession() {
              if (
                !(await dependencies.revoker.revokeCurrent({
                  ...principal,
                  correlationId,
                }))
              ) {
                throw new AuthenticationError('Session is no longer active.');
              }
            },
          });
          reply.header(
            'Set-Cookie',
            'refreshToken=; Path=/v1/auth/tokens/refresh; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; HttpOnly; Secure; SameSite=Strict',
          );
          return reply.status(204).send();
        } catch (error: unknown) {
          let status: number;
          let code: string;
          if (
            error instanceof AuthenticationError ||
            error instanceof ValidationError
          ) {
            try {
              await dependencies.audit.recordAuthentication({
                action: 'logout',
                outcome: 'denied',
                tenantId: null,
                principalId: null,
                sessionId: null,
                correlationId,
                occurredAt: new Date().toISOString(),
              });
            } catch (auditError: unknown) {
              app
                .getHttpAdapter()
                .getInstance()
                .log.error(
                  {
                    correlationId,
                    errorType:
                      auditError instanceof Error
                        ? auditError.name
                        : 'UnknownFailure',
                  },
                  'Failed to audit tenant logout denial',
                );
              return reply.status(503).type('application/problem+json').send({
                type: 'about:blank',
                title: 'dependency_unavailable',
                status: 503,
                code: 'dependency_unavailable',
                correlationId,
              });
            }
            status = error instanceof AuthenticationError ? 401 : 422;
            code =
              error instanceof AuthenticationError
                ? 'authentication_required'
                : 'validation_failed';
          } else {
            status = 503;
            code = 'dependency_unavailable';
            app
              .getHttpAdapter()
              .getInstance()
              .log.error(
                {
                  correlationId,
                  errorType:
                    error instanceof Error ? error.name : 'UnknownFailure',
                },
                'Tenant logout failed',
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
