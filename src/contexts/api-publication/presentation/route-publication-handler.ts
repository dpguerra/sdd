import {
  AuthorizationError,
  ValidationError,
} from '../../../shared/application/errors/error-hierarchy';
import { RequestContext } from '../../../shared/application/security/request-context';
import {
  PublicationRequest,
  PublicationDependencies,
  registerPublication,
  withdrawPublication,
  revalidateApplicationCapability,
  updatePublication,
  disablePublication,
} from '../application/publication-service';

export type RoutePublicationAction =
  'register' | 'update' | 'disable' | 'withdraw' | 'revalidate';

export async function handleRoutePublication(
  action: RoutePublicationAction,
  context: RequestContext,
  input: unknown,
  dependencies: PublicationDependencies,
  applicationCapabilityAvailable = true,
): Promise<unknown> {
  if (
    !context.principal.principalId.trim() ||
    !context.principal.sessionId.trim() ||
    !context.correlationId.trim()
  ) {
    throw new AuthorizationError(
      'Route publication handler requires authorization context.',
    );
  }
  if (action === 'register') {
    if (typeof input !== 'object') {
      throw new ValidationError('Publication request is required.');
    }
    return registerPublication(
      context,
      input as PublicationRequest,
      dependencies,
    );
  }
  if (action === 'withdraw') {
    if (typeof input !== 'string') {
      throw new ValidationError('Route publication id is required.');
    }
    return withdrawPublication(context, input, dependencies);
  }
  if (action === 'disable') {
    if (typeof input !== 'string') {
      throw new ValidationError('Route publication id is required.');
    }
    return disablePublication(context, input, dependencies);
  }
  if (action === 'update') {
    if (
      typeof input !== 'object' ||
      input === null ||
      !('routeId' in input) ||
      !('configuration' in input)
    ) {
      throw new ValidationError('Route update request is required.');
    }
    return updatePublication(
      context,
      String(input.routeId),
      input.configuration as Readonly<Record<string, unknown>>,
      dependencies,
    );
  }
  if (typeof input !== 'string') {
    throw new ValidationError('Route publication id is required.');
  }
  const route = await dependencies.store.get(input);
  if (route === null) {
    throw new ValidationError('Route publication was not found.');
  }
  return revalidateApplicationCapability(
    route,
    applicationCapabilityAvailable,
    true,
    dependencies.clock.now(),
  );
}
