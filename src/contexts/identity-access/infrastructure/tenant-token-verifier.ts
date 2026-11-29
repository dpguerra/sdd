import { createHmac } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';
import {
  AuthenticationError,
  ValidationError,
} from '../../../shared/application/errors/error-hierarchy';
import { TenantTokenPrincipal, TenantTokenVerifierPort } from '../application/ports/tenant-token-verifier';
import { TenantTokenIssuerPort } from '../application/authenticate-user';
import { RefreshClaims, RefreshTokenVerifierPort } from '../application/session-lifecycle';

export function tenantSigningKey(platformKey: string): string {
  if (platformKey.length < 32) throw new ValidationError('Token signing key is invalid.');
  return createHmac('sha256', platformKey).update('tenant-access-token-v1').digest('hex');
}

export class TenantTokenIssuer implements TenantTokenIssuerPort {
  constructor(private readonly signingKey: string) {
    if (signingKey.length < 32) throw new ValidationError('Tenant token signing key is invalid.');
  }

  issue(input: Parameters<TenantTokenIssuerPort['issue']>[0]): ReturnType<TenantTokenIssuerPort['issue']> {
    const claims = {
      sub: input.userId, tenant: input.tenantId, sessionId: input.sessionId,
      scope: 'tenant', iat: input.issuedAt, generation: input.generation ?? 0,
    };
    return {
      accessToken: jwt.sign(
        { ...claims, tokenType: 'access', roles: input.roles },
        this.signingKey, { algorithm: 'HS256', expiresIn: 900 },
      ),
      refreshToken: jwt.sign(
        { ...claims, tokenType: 'refresh' },
        this.signingKey, { algorithm: 'HS256', expiresIn: 604800 },
      ),
    };
  }
}

export class TenantTokenVerifier implements TenantTokenVerifierPort, RefreshTokenVerifierPort {
  constructor(
    private readonly signingKey: string,
    private readonly prisma: PrismaClient,
  ) {
    if (signingKey.length < 32) throw new ValidationError('Tenant token verification key is invalid.');
  }

  verifyRefresh(token: string): RefreshClaims {
    let claims: jwt.JwtPayload | string;
    try {
      claims = jwt.verify(token, this.signingKey, { algorithms: ['HS256'] });
    } catch (error: unknown) {
      if (error instanceof jwt.JsonWebTokenError) throw new AuthenticationError('The refresh token is invalid.');
      throw error;
    }
    if (
      typeof claims === 'string' || typeof claims.exp !== 'number' ||
      typeof claims.sub !== 'string' || !claims.sub.trim() ||
      typeof claims.sessionId !== 'string' || !claims.sessionId.trim() ||
      typeof claims.tenant !== 'string' || !claims.tenant.trim() ||
      claims.scope !== 'tenant' || claims.tokenType !== 'refresh' ||
      (claims.generation !== undefined &&
        (!Number.isSafeInteger(claims.generation) || claims.generation < 0))
    ) throw new AuthenticationError('The refresh token is invalid.');
    return {
      principalId: claims.sub, tenantId: claims.tenant,
      sessionId: claims.sessionId, generation: claims.generation ?? 0,
    };
  }

  async verify(authorization: string | undefined): Promise<TenantTokenPrincipal> {
    const match = typeof authorization === 'string' ? /^Bearer ([^\s]+)$/i.exec(authorization) : null;
    if (!match?.[1]) throw new AuthenticationError('A bearer token is required.');
    let claims: jwt.JwtPayload | string;
    try {
      claims = jwt.verify(match[1], this.signingKey, { algorithms: ['HS256'] });
    } catch (error: unknown) {
      if (error instanceof jwt.JsonWebTokenError) throw new AuthenticationError('The bearer token is invalid.');
      throw error;
    }
    if (
      typeof claims === 'string' ||
      typeof claims.exp !== 'number' ||
      typeof claims.sub !== 'string' || !claims.sub.trim() ||
      typeof claims.sessionId !== 'string' || !claims.sessionId.trim() ||
      typeof claims.tenant !== 'string' || !claims.tenant.trim() ||
      claims.scope !== 'tenant' || claims.tokenType !== 'access'
    ) {
      throw new AuthenticationError('The bearer token is invalid.');
    }
    const rows = await this.prisma.$queryRaw<Array<{ role_id: string | null }>>(Prisma.sql`
      SELECT r.role_id
      FROM identity.users u
      JOIN tenant.tenants t ON t.id = u.tenant_id AND t.status = 'active'
      JOIN identity.session_status s ON s.principal_id = u.id AND s.status = 'active'
      LEFT JOIN identity.user_roles r ON r.user_id = u.id AND r.tenant_id = u.tenant_id
      WHERE u.id = ${claims.sub} AND u.tenant_id = ${claims.tenant}
        AND u.status = 'active' AND s.session_id = ${claims.sessionId}
    `);
    if (rows.length === 0) throw new AuthenticationError('The bearer token is no longer active.');
    return {
      principalId: claims.sub,
      sessionId: claims.sessionId,
      tenantId: claims.tenant,
      roles: rows.flatMap((row) => row.role_id === null ? [] : [row.role_id]),
    };
  }
}
