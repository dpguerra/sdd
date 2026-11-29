import { createHmac, randomUUID } from 'node:crypto';
import { NestFastifyApplication } from '@nestjs/platform-fastify';
import bcrypt from 'bcryptjs';
import { createUser, replaceRoles } from '../../contexts/identity-access/application/commands/manage-tenant-users';
import { IdentityRepository, RoleReplacementAuditEffects } from '../../contexts/identity-access/application/ports/identity-repository';
import { TenantUserLifecyclePort } from '../../contexts/identity-access/application/ports/tenant-user-lifecycle';
import { SessionStatusPort } from '../../contexts/identity-access/application/ports/session-status';
import { TenantTokenPrincipal, TenantTokenVerifierPort } from '../../contexts/identity-access/application/ports/tenant-token-verifier';
import { tenantRoles } from '../../contexts/identity-access/domain/user-role';
import {
  AuthenticationError,
  AuthorizationError,
  BusinessRuleError,
  InfrastructureError,
  ValidationError,
} from '../../shared/application/errors/error-hierarchy';

export function registerTenantUserRoutes(
  app: NestFastifyApplication,
  dependencies: {
    readonly repository: IdentityRepository;
    readonly lifecycle: TenantUserLifecyclePort;
    readonly sessions: SessionStatusPort;
    readonly tokens: TenantTokenVerifierPort;
    readonly fingerprintKey: string;
    readonly roleAudit: RoleReplacementAuditEffects;
  },
): void {
  const server = app.getHttpAdapter().getInstance();
  server.addContentTypeParser(
    'application/merge-patch+json',
    { parseAs: 'string' },
    server.getDefaultJsonParser('error', 'error'),
  );
  app
    .getHttpAdapter()
    .getInstance()
    .post<{ Params: { tenantId: string } }>(
      '/v1/tenants/:tenantId/users',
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
            principal.tenantId !== request.params.tenantId ||
            !principal.roles.includes('tenant_admin')
          ) {
            throw new AuthorizationError(
              'Tenant administrator authority is required.',
            );
          }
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
            !('email' in body) ||
            typeof body.email !== 'string' ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email) ||
            body.email.length > 254 ||
            !('password' in body) ||
            typeof body.password !== 'string' ||
            body.password.length === 0 ||
            bcrypt.truncates(body.password) ||
            !('displayName' in body) ||
            typeof body.displayName !== 'string' ||
            !body.displayName.trim() ||
            body.displayName.length > 200 ||
            !('roles' in body) ||
            !Array.isArray(body.roles) ||
            body.roles.length === 0 ||
            body.roles.some(
              (role: unknown) =>
                typeof role !== 'string' || !tenantRoles.includes(role),
            ) ||
            new Set(body.roles).size !== body.roles.length ||
            Object.keys(body).some(
              (key) =>
                !['email', 'password', 'displayName', 'roles'].includes(key),
            )
          )
            throw new ValidationError('Invalid user input.');
          const roles: string[] = body.roles;
          const key = request.headers['idempotency-key'];
          if (typeof key !== 'string' || !key.trim() || key.length > 255) {
            throw new ValidationError('Idempotency key is required.');
          }
          const fingerprint = createHmac('sha256', dependencies.fingerprintKey)
            .update('createTenantUser\0')
            .update(
              JSON.stringify({
                tenantId: principal.tenantId,
                email: body.email,
                password: body.password,
                displayName: body.displayName,
                roles,
              }),
            )
            .digest('hex');
          const user = await createUser(
            {
              principal,
              scope: { kind: 'tenant', tenantId: principal.tenantId },
              correlationId,
            },
            {
              tenantId: principal.tenantId,
              email: body.email,
              password: body.password,
              displayName: body.displayName,
              roles,
              idempotency: { key, fingerprint },
            },
            {
              sessions: dependencies.sessions,
              authorization: {
                async authorize(context, action) {
                  return context.principal.principalId ===
                    principal.principalId &&
                    context.principal.sessionId === principal.sessionId &&
                    context.scope.kind === 'tenant' &&
                    context.scope.tenantId === principal.tenantId &&
                    action === 'createTenantUser' &&
                    principal.roles.includes('tenant_admin')
                    ? { allowed: true }
                    : {
                        allowed: false,
                        reason: 'Tenant administrator authority is required.',
                      };
                },
              },
              repository: dependencies.repository,
              clock: { now: () => new Date().toISOString() },
              passwordHasher: {
                async hash(password) {
                  return bcrypt.hash(password, await bcrypt.genSalt());
                },
                async verify(password, hash) {
                  return bcrypt.compare(password, hash);
                },
              },
              identity: { newUserId: randomUUID },
            },
          );
          reply.header('ETag', '"1"');
          return reply.status(201).send({
            id: user.id,
            tenantId: user.tenantId,
            email: user.email,
            displayName: user.displayName,
            roles,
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
            code =
              error.code === 'TENANT_NOT_FOUND'
                ? 'resource_not_found'
                : error.code === 'IDEMPOTENCY_CONFLICT'
                  ? 'idempotency_key_reused'
                  : 'conflict';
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
                'Tenant user creation failed',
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
    .put<{ Params: { tenantId: string; userId: string } }>(
      '/v1/tenants/:tenantId/users/:userId/roles',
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
        let principal: TenantTokenPrincipal | undefined;
        try {
          principal = await dependencies.tokens.verify(request.headers.authorization);
          if (principal.tenantId !== request.params.tenantId || !principal.roles.includes('tenant_admin')) {
            throw new AuthorizationError('Tenant administrator authority is required.');
          }
          if (suppliedCorrelationId !== undefined && suppliedCorrelationId !== correlationId) {
            throw new ValidationError('Invalid correlation identifier.');
          }
          const body: unknown = request.body;
          if (
            typeof body !== 'object' || body === null || Array.isArray(body) ||
            !('roles' in body) || !Array.isArray(body.roles) ||
            body.roles.some((role: unknown) => typeof role !== 'string' || !tenantRoles.includes(role)) ||
            new Set(body.roles).size !== body.roles.length ||
            Object.keys(body).some((key) => key !== 'roles')
          ) throw new ValidationError('Invalid tenant role catalog selection.');
          const ifMatch = request.headers['if-match'];
          if (ifMatch === undefined) {
            throw new BusinessRuleError('If-Match is required.', 'PRECONDITION_REQUIRED');
          }
          const match = typeof ifMatch === 'string' ? /^"([1-9]\d*)"$/.exec(ifMatch) : null;
          if (!match?.[1] || !Number.isSafeInteger(Number(match[1]))) {
            throw new ValidationError('A strong user ETag is required.');
          }
          const caller = principal;
          const result = await replaceRoles(
            { principal: caller, scope: { kind: 'tenant', tenantId: caller.tenantId }, correlationId },
            request.params.tenantId, request.params.userId, body.roles, Number(match[1]),
            {
              sessions: dependencies.sessions,
              authorization: {
                async authorize(context, action) {
                  return context.principal.principalId === caller.principalId &&
                    context.principal.sessionId === caller.sessionId &&
                    context.scope.kind === 'tenant' && context.scope.tenantId === caller.tenantId &&
                    action === 'replaceTenantUserRoles' && caller.roles.includes('tenant_admin')
                    ? { allowed: true }
                    : { allowed: false, reason: 'Tenant administrator authority is required.' };
                },
              },
              repository: dependencies.repository,
              clock: { now: () => new Date().toISOString() },
              passwordHasher: {
                async hash(password) { return bcrypt.hash(password, await bcrypt.genSalt()); },
                async verify(password, hash) { return bcrypt.compare(password, hash); },
              },
              identity: { newUserId: randomUUID },
            },
          );
          if (result === 'not_found') throw new BusinessRuleError('User not found.', 'USER_NOT_FOUND');
          if (result === 'precondition_failed') throw new BusinessRuleError('User version is stale.', 'PRECONDITION_FAILED');
          if (result === 'authorization_denied') throw new AuthorizationError('Tenant administrator authority is required.');
          const user = await dependencies.lifecycle.read(caller.tenantId, request.params.userId);
          if (user === null) throw new InfrastructureError('User not found after replacement.');
          reply.header('ETag', `"${user.version}"`);
          return reply.status(200).send(user);
        } catch (error: unknown) {
          let status: number;
          let code: string;
          if (error instanceof AuthenticationError) {
            status = 401; code = 'authentication_required';
          } else if (error instanceof AuthorizationError) {
            status = 403; code = 'authorization_denied';
          } else if (error instanceof ValidationError) {
            status = 422; code = 'validation_failed';
          } else if (error instanceof BusinessRuleError) {
            if (error.code === 'USER_NOT_FOUND') { status = 404; code = 'resource_not_found'; }
            else if (error.code === 'PRECONDITION_REQUIRED') { status = 428; code = 'precondition_required'; }
            else if (error.code === 'PRECONDITION_FAILED') { status = 412; code = 'precondition_failed'; }
            else { status = 409; code = 'conflict'; }
          } else {
            status = 503; code = 'dependency_unavailable';
            app.getHttpAdapter().getInstance().log.error({
              correlationId, errorType: error instanceof Error ? error.name : 'UnknownFailure',
            }, 'Tenant role replacement failed');
          }
          if (status !== 503) {
            try {
              await dependencies.roleAudit.recordRoleReplacement({
                tenantId: principal?.tenantId ?? null,
                actorId: principal?.principalId ?? null,
                targetId: request.params.userId,
                correlationId,
                occurredAt: new Date().toISOString(),
                outcome: 'denied',
                reason: code,
              });
            } catch (auditError: unknown) {
              app.getHttpAdapter().getInstance().log.error({
                correlationId, errorType: auditError instanceof Error ? auditError.name : 'UnknownFailure',
              }, 'Failed to audit tenant role replacement denial');
              status = 503; code = 'dependency_unavailable';
            }
          }
          return reply.status(status).type('application/problem+json').send({
            type: 'about:blank', title: code, status, code, correlationId,
          });
        }
      },
    );
  app
    .getHttpAdapter()
    .getInstance()
    .get<{ Params: { tenantId: string; userId: string } }>(
      '/v1/tenants/:tenantId/users/:userId',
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
          if (
            principal.tenantId !== request.params.tenantId ||
            !(
              principal.roles.includes('tenant_admin') ||
              (principal.roles.includes('user') &&
                principal.principalId === request.params.userId)
            )
          ) {
            throw new AuthorizationError('User access is not authorized.');
          }
          const user = await dependencies.lifecycle.read(
            principal.tenantId,
            request.params.userId,
          );
          if (user === null) {
            return reply.status(404).type('application/problem+json').send({
              type: 'about:blank',
              title: 'resource_not_found',
              status: 404,
              code: 'resource_not_found',
              correlationId,
            });
          }
          reply.header('ETag', `"${user.version}"`);
          return reply.status(200).send(user);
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
                'Tenant user read failed',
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
    .patch<{ Params: { tenantId: string; userId: string } }>(
      '/v1/tenants/:tenantId/users/:userId',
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
            principal.tenantId !== request.params.tenantId ||
            !principal.roles.includes('tenant_admin')
          ) {
            throw new AuthorizationError(
              'Tenant administrator authority is required.',
            );
          }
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
            !('status' in body) ||
            body.status !== 'deactivated' ||
            Object.keys(body).some((key) => key !== 'status')
          ) {
            throw new ValidationError('Only user deactivation is supported.');
          }
          const ifMatch = request.headers['if-match'];
          if (ifMatch === undefined) {
            return reply.status(428).type('application/problem+json').send({
              type: 'about:blank',
              title: 'precondition_required',
              status: 428,
              code: 'precondition_required',
              correlationId,
            });
          }
          const match =
            typeof ifMatch === 'string' ? /^"([1-9]\d*)"$/.exec(ifMatch) : null;
          if (!match?.[1] || !Number.isSafeInteger(Number(match[1]))) {
            throw new ValidationError('A strong user ETag is required.');
          }
          const result = await dependencies.lifecycle.deactivate({
            tenantId: principal.tenantId,
            userId: request.params.userId,
            expectedVersion: Number(match[1]),
            now: new Date().toISOString(),
          });
          if (result.outcome !== 'updated') {
            const status = result.outcome === 'not_found' ? 404 : 412;
            const code =
              result.outcome === 'not_found'
                ? 'resource_not_found'
                : 'precondition_failed';
            return reply.status(status).type('application/problem+json').send({
              type: 'about:blank',
              title: code,
              status,
              code,
              correlationId,
            });
          }
          reply.header('ETag', `"${result.user.version}"`);
          return reply.status(200).send(result.user);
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
                'Tenant user deactivation failed',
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
