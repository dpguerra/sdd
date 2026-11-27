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
  const missing = Object.entries(evidence)
    .filter(([, passed]) => passed !== true)
    .map(([gate]) => gate);
  return Object.freeze({
    channel,
    available: missing.length === 0,
    missingGates: Object.freeze(missing),
  });
}
