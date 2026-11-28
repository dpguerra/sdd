import { AuthenticatedPrincipal } from '../../../../shared/application/security/request-context';

export interface PlatformTokenVerifierPort {
  verify(authorization: string | undefined): AuthenticatedPrincipal;
}
