export interface AuditEvidence {
  readonly eventId: string;
  readonly occurredAt: string;
  readonly actorId: string;
  readonly action: string;
  readonly targetId: string;
  readonly correlationId: string;
  readonly scope:
    | { readonly kind: 'tenant'; readonly tenantId: string }
    | { readonly kind: 'platform' };
  readonly outcome: 'accepted' | 'denied';
}

export interface AuditWriter {
  append(evidence: Readonly<AuditEvidence>): Promise<void>;
}
