import { AuthorizationError, ValidationError } from '../../../shared/application/errors/error-hierarchy';
import { AuthorizationPort, RequestContext, requireAuthorization, snapshotRequestContext } from '../../../shared/application/security/request-context';
import { StandardsVersion } from '../domain/standards-models';

export interface StandardsHistoryStore {
  publish(version: StandardsVersion): Promise<void>;
  get(version: string): Promise<StandardsVersion | null>;
}

export interface StandardsPublishEvidence {
  readonly actorId: string;
  readonly reason: string;
  readonly evidenceReference: string;
  readonly correlationId: string;
  readonly occurredAt: string;
}

export async function publishStandards(
  context: RequestContext,
  version: StandardsVersion,
  authorization: AuthorizationPort,
  history: StandardsHistoryStore,
  evidence: StandardsPublishEvidence,
): Promise<StandardsVersion> {
  const snapshot = snapshotRequestContext(context);
  await requireAuthorization(authorization, snapshot, 'publishStandards');
  if (snapshot.scope.kind !== 'platform') {
    throw new AuthorizationError('Standards publish requires platform authority.');
  }
  if (
    !evidence.actorId.trim() ||
    !evidence.reason.trim() ||
    !evidence.evidenceReference.trim() ||
    !evidence.correlationId.trim() ||
    !Number.isFinite(Date.parse(evidence.occurredAt))
  ) {
    throw new ValidationError('Standards publication evidence is incomplete.');
  }
  if (await history.get(version.version) !== null) {
    throw new ValidationError('Standards version is already released.');
  }
  const published = Object.freeze({
    ...version,
    breakingChanges: Object.freeze([...version.breakingChanges]),
    status: 'published' as const,
  });
  await history.publish(published);
  return published;
}
