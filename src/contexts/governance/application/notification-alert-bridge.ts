import {
  AuthorizationError,
  ValidationError,
} from '../../../shared/application/errors/error-hierarchy';
import {
  RequestContext,
  snapshotRequestContext,
} from '../../../shared/application/security/request-context';

export interface GovernanceAlert {
  readonly alertId: string;
  readonly sourceModule: string;
  readonly sourceCapability: string;
  readonly severity: 'info' | 'warning' | 'critical';
  readonly tenantId: string | null;
  readonly recommendedAction: string;
  readonly occurredAt: string;
}

export interface AlertNotificationIntent {
  readonly scopeType: 'tenant' | 'platform';
  readonly tenantId: string | null;
  readonly sourceContext: 'governance-alert';
  readonly sourceModule: string;
  readonly sourceCapability: string;
  readonly purpose: 'operational-alert';
  readonly notificationType: 'health-alert';
  readonly logicalRecipientRef: string;
  readonly classification: 'internal';
  readonly actionContext: Readonly<{
    alertId: string;
    recommendedAction: string;
  }>;
  readonly correlationId: string;
  readonly traceContext: string | null;
}

export function createAlertNotificationIntent(
  context: RequestContext,
  alert: GovernanceAlert,
  logicalRecipientRef: string,
): AlertNotificationIntent {
  const snapshot = snapshotRequestContext(context);
  if (
    !alert.alertId.trim() ||
    !alert.sourceModule.trim() ||
    !alert.sourceCapability.trim() ||
    !logicalRecipientRef.trim() ||
    !Number.isFinite(Date.parse(alert.occurredAt))
  ) {
    throw new ValidationError('Governance alert evidence is incomplete.');
  }
  if (
    snapshot.scope.kind === 'tenant' &&
    (alert.tenantId === null || alert.tenantId !== snapshot.scope.tenantId)
  ) {
    throw new AuthorizationError(
      'Alert tenant scope mismatches the authoritative context.',
    );
  }
  return Object.freeze({
    scopeType:
      snapshot.scope.kind === 'tenant' ? ('tenant' as const) : ('platform' as const),
    tenantId:
      snapshot.scope.kind === 'tenant' ? snapshot.scope.tenantId : null,
    sourceContext: 'governance-alert' as const,
    sourceModule: alert.sourceModule,
    sourceCapability: alert.sourceCapability,
    purpose: 'operational-alert' as const,
    notificationType: 'health-alert' as const,
    logicalRecipientRef,
    classification: 'internal' as const,
    actionContext: Object.freeze({
      alertId: alert.alertId,
      recommendedAction: alert.recommendedAction,
    }),
    correlationId: snapshot.correlationId,
    traceContext: null,
  });
}
