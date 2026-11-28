import jwt from 'jsonwebtoken';
import {
  AuthenticationError,
  AuthorizationError,
  ValidationError,
} from '../../../shared/application/errors/error-hierarchy';
import { AuthenticatedPrincipal } from '../../../shared/application/security/request-context';
import { PlatformTokenVerifierPort } from '../application/ports/platform-token-verifier';

export class PlatformTokenVerifier implements PlatformTokenVerifierPort {
  constructor(private readonly signingKey: string) {
    if (signingKey.length < 32) {
      throw new ValidationError('Platform token verification key is invalid.');
    }
  }

  verify(authorization: string | undefined): AuthenticatedPrincipal {
    const match = typeof authorization === 'string'
      ? /^Bearer ([^\s]+)$/i.exec(authorization)
      : null;
    if (!match?.[1]) {
      throw new AuthenticationError('A bearer token is required.');
    }
    let claims: jwt.JwtPayload | string;
    try {
      claims = jwt.verify(match[1], this.signingKey, { algorithms: ['HS256'] });
    } catch (error: unknown) {
      if (error instanceof jwt.JsonWebTokenError) {
        throw new AuthenticationError('The bearer token is invalid.');
      }
      throw error;
    }
    if (
      typeof claims === 'string' ||
      typeof claims.exp !== 'number' ||
      typeof claims.sub !== 'string' ||
      !claims.sub.trim() ||
      typeof claims.sessionId !== 'string' ||
      !claims.sessionId.trim() ||
      claims.tokenType === 'refresh'
    ) {
      throw new AuthenticationError('The bearer token is invalid.');
    }
    if (
      claims.scope !== 'platform' ||
      !Array.isArray(claims.roles) ||
      !claims.roles.includes('platform_operator')
    ) {
      throw new AuthorizationError('Platform operator authority is required.');
    }
    return Object.freeze({
      principalId: claims.sub,
      sessionId: claims.sessionId,
    });
  }
}
