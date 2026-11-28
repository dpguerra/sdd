import {
  AuthorizationError,
  ValidationError,
} from '../../../shared/application/errors/error-hierarchy';
import {
  AuthorizationPort,
  RequestContext,
  requireAuthorization,
  snapshotRequestContext,
} from '../../../shared/application/security/request-context';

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
  readonly eventDeliveries: readonly HealthEventDelivery[];
  readonly correlationId: string;
}

export interface HealthEventDelivery {
  readonly eventId: string;
  readonly subscriptionId: string;
  readonly subscriberModuleId: string;
  readonly tenantId: string;
  readonly status: 'pending' | 'retryable' | 'delivered' | 'dead_letter';
  readonly attemptCount: number;
  readonly nextAttemptAt: string | null;
  readonly lastError: string | null;
  readonly assignedAt: string;
  readonly processedAt: string | null;
}

export interface PersistenceProjectionHealth {
  readonly ownerModuleId: string;
  readonly tenantId: string;
  readonly projectionId: string;
  readonly status: 'healthy' | 'stale' | 'rebuilding' | 'unavailable';
  readonly secretMarker?: string;
}

export interface NotificationReadinessDependencies {
  readonly tenantId: string | null;
  readonly capabilityAvailable: boolean;
  readonly emailChannelAvailable: boolean;
  readonly emailProviderAvailable: boolean;
  readonly providerDetail: string;
}

export async function buildNotificationHealthView(
  context: RequestContext,
  consumerHealth: readonly ModuleHealth[],
  dependencies: NotificationReadinessDependencies,
  authorization: AuthorizationPort,
): Promise<HealthView> {
  const unavailableDependencies: string[] = [];
  if (!dependencies.capabilityAvailable) unavailableDependencies.push('capability');
  if (!dependencies.emailChannelAvailable) unavailableDependencies.push('channel:EMAIL');
  if (!dependencies.emailProviderAvailable) unavailableDependencies.push('provider:EMAIL');

  const notificationHealth: ModuleHealth = {
    moduleId: 'platform-notification',
    tenantId: dependencies.tenantId,
    status: !dependencies.capabilityAvailable
      ? 'unavailable'
      : unavailableDependencies.length > 0 ? 'degraded' : 'healthy',
    unavailableDependencies,
  };
  return buildAuthorizedHealthView(
    context,
    [...consumerHealth, notificationHealth],
    [],
    authorization,
  );
}

export function buildPersistenceProjectionHealth(
  context: RequestContext,
  reports: readonly PersistenceProjectionHealth[],
): readonly PersistenceProjectionHealth[] {
  const snapshot = snapshotRequestContext(context);
  for (const report of reports) {
    if (
      !report.ownerModuleId.trim() ||
      !report.tenantId.trim() ||
      !report.projectionId.trim()
    ) {
      throw new ValidationError('Persistence/projection health identity is incomplete.');
    }
  }
  const tenantId =
    snapshot.scope.kind === 'tenant' ? snapshot.scope.tenantId : null;
  if (tenantId === null) {
    return Object.freeze(reports.map((report) => Object.freeze({
      ownerModuleId: report.ownerModuleId,
      tenantId: report.tenantId,
      projectionId: report.projectionId,
      status: report.status,
    })));
  }
  return Object.freeze(
    reports
      .filter((report) => report.tenantId === tenantId)
      .map((report) =>
        Object.freeze({
          ownerModuleId: report.ownerModuleId,
          tenantId: report.tenantId,
          projectionId: report.projectionId,
          status: report.status,
        }),
      ),
  );
}

export async function buildAuthorizedHealthView(
  context: RequestContext,
  moduleHealth: readonly ModuleHealth[],
  deliveries: readonly HealthEventDelivery[],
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
