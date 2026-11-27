import { ValidationError } from '../../../shared/application/errors/error-hierarchy';
import { AuditEvidence, AuditWriter } from './ports/audit-writer';

export async function recordIdentityAudit(
  writer: AuditWriter,
  evidence: Readonly<AuditEvidence>,
): Promise<void> {
  if (
    evidence.scope.kind === 'tenant' &&
    evidence.actorId.trim() &&
    evidence.action.trim() &&
    evidence.targetId.trim()
  ) {
    await writer.append(
      Object.freeze({
        ...evidence,
        actorType: evidence.actorType ?? 'user',
        targetType: evidence.targetType ?? 'identity',
        reason: evidence.reason ?? null,
      }),
    );
    return;
  }
  if (
    evidence.scope.kind === 'platform' &&
    evidence.actorId.trim() &&
    evidence.action.trim()
  ) {
    await writer.append(
      Object.freeze({
        ...evidence,
        actorType: evidence.actorType ?? 'service',
        targetType: evidence.targetType ?? 'identity',
        reason: evidence.reason ?? null,
      }),
    );
    return;
  }
  throw new ValidationError('Invalid identity audit evidence.');
}
