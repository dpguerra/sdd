import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

export type ExposedChannel = 'rest' | 'cli' | 'mcp' | 'gui' | 'sdk';

export interface ChannelConformanceEvidence {
  readonly authorization: boolean;
  readonly tenant: boolean;
  readonly policy: boolean;
  readonly validation: boolean;
  readonly idempotency: boolean;
  readonly concurrency: boolean;
  readonly retry: boolean;
  readonly audit: boolean;
  readonly correlation: boolean;
  readonly trace: boolean;
  readonly architecture: boolean;
  readonly directNotificationPersistenceAccess?: boolean;
  readonly canonicalAuthorization?: boolean;
}

export interface ChannelConformanceResult {
  readonly channel: ExposedChannel;
  readonly available: boolean;
  readonly missingGates: readonly string[];
}

export function gateChannelConformance(
  channel: ExposedChannel,
  exposed: boolean,
  evidence: ChannelConformanceEvidence,
): ChannelConformanceResult {
  if (!['rest', 'cli', 'mcp', 'gui', 'sdk'].includes(channel)) {
    throw new ValidationError('Unknown exposure channel.');
  }
  if (!exposed) {
    return Object.freeze({
      channel,
      available: false,
      missingGates: Object.freeze([]),
    });
  }
  if (evidence.directNotificationPersistenceAccess === true) {
    throw new ValidationError(
      'Notification channel direct persistence access is prohibited; use the canonical Application capability.',
    );
  }
  if (
    evidence.canonicalAuthorization !== undefined &&
    evidence.authorization !== evidence.canonicalAuthorization
  ) {
    throw new ValidationError(
      'Notification channel authorization differs from the canonical Application capability.',
    );
  }
  const missing = Object.entries(evidence)
    .filter(([gate]) =>
      gate !== 'directNotificationPersistenceAccess' &&
      gate !== 'canonicalAuthorization',
    )
    .filter(([, passed]) => passed !== true)
    .map(([gate]) => gate);
  return Object.freeze({
    channel,
    available: missing.length === 0,
    missingGates: Object.freeze(missing),
  });
}
