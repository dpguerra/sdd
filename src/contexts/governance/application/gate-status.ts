export type GateStatus =
  | 'CLOSED'
  | 'DECIDED'
  | 'DEFERRED'
  | 'OPEN';

export interface GateRecord {
  readonly gateId: string;
  readonly status: GateStatus;
  readonly owner: string;
  readonly evidence: string;
  readonly stoppingCondition: string;
  readonly exactBlockedWork: string;
}

export function validateGateRegister(
  records: readonly GateRecord[],
): { readonly complete: boolean; readonly missingFields: readonly string[] } {
  const missing: string[] = [];
  const ids = new Set<string>();
  for (const record of records) {
    if (ids.has(record.gateId)) missing.push(`${record.gateId}:duplicate`);
    ids.add(record.gateId);
    if (
      !record.owner.trim() ||
      !record.evidence.trim() ||
      !record.stoppingCondition.trim() ||
      !record.exactBlockedWork.trim()
    ) {
      missing.push(`${record.gateId}:incomplete`);
    }
  }
  return Object.freeze({
    complete: missing.length === 0,
    missingFields: Object.freeze(missing),
  });
}
