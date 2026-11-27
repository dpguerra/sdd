export interface AuditEvidence {
  readonly eventId: string;
  readonly occurredAt: string;
  readonly actorType?: string;
  readonly actorId: string;
  readonly action: string;
  readonly targetType?: string;
  readonly targetId: string;
  readonly correlationId: string;
  readonly traceId?: string;
  readonly reason?: string | null;
  readonly scope:
    | { readonly kind: 'tenant'; readonly tenantId: string }
    | { readonly kind: 'platform' };
  readonly outcome: 'accepted' | 'denied';
}

export interface AuditWriter<E extends AuditEvidence = AuditEvidence> {
  append(evidence: Readonly<E>): Promise<void>;
}
