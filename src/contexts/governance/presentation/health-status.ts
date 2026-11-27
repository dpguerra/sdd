import {
  AuthorizationError,
} from '../../../shared/application/errors/error-hierarchy';
import {
  AuthorizationPort,
  RequestContext,
  requireAuthorization,
  snapshotRequestContext,
} from '../../../shared/application/security/request-context';
import { EventDelivery } from '../../event-bus/application/validate-event-context';

export interface ModuleHealth {
  readonly moduleId: string;
  readonly status: 'healthy' | 'degraded' | 'unavailable';
  readonly tenantId: string | null;
  readonly unavailableDependencies: readonly string[];
}

export interface HealthView {
  readonly scope: 'tenant' | 'platform';
  readonly tenantId: string | null;
  readonly modules: readonly ModuleHealth[];
  readonly eventDeliveries: readonly EventDelivery[];
  readonly correlationId: string;
}

export async function buildAuthorizedHealthView(
  context: RequestContext,
  moduleHealth: readonly ModuleHealth[],
  deliveries: readonly EventDelivery[],
  authorization: AuthorizationPort,
): Promise<HealthView> {
  const snapshot = snapshotRequestContext(context);
  const tenantId =
    snapshot.scope.kind === 'tenant' ? snapshot.scope.tenantId : null;
  if (snapshot.scope.kind === 'tenant') {
    const unauthorized = moduleHealth.filter(
      (module) => module.tenantId !== null && module.tenantId !== tenantId,
    );
    if (unauthorized.length > 0) {
      throw new AuthorizationError('Health view crosses tenant scope.');
    }
  }
  await requireAuthorization(
    authorization,
    snapshot,
    'viewPlatformHealth',
  );
  return {
    scope: snapshot.scope.kind,
    tenantId,
    modules: Object.freeze(
      moduleHealth.map((module) =>
        Object.freeze({
          ...module,
          unavailableDependencies: Object.freeze([
            ...module.unavailableDependencies,
          ]),
        }),
      ),
    ),
    eventDeliveries: Object.freeze(
      deliveries
        .filter((delivery) =>
          snapshot.scope.kind === 'platform'
            ? true
            : delivery.tenantId === tenantId,
        )
        .map((delivery) =>
          Object.freeze({
            ...delivery,
            lastError: null,
          }),
        ),
    ),
    correlationId: snapshot.correlationId,
  };
}
