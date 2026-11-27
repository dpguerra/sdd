export type NotificationChannel = 'EMAIL';

export interface NotificationDestination {
  readonly logicalRecipientRef: string;
  readonly destinationRef: string;
  readonly classification: string;
  readonly tenantId: string | null;
}

export interface NotificationProviderResult {
  readonly status:
    | 'queued'
    | 'submitted'
    | 'accepted'
    | 'delivered'
    | 'retryable_failure'
    | 'terminal_failure'
    | 'unknown';
  readonly evidenceRef: string;
  readonly normalizedOutcome: string;
}

export interface NotificationDeliveryPort {
  resolveDestination(
    recipientRef: string,
    scope: 'tenant' | 'platform',
    tenantId: string | null,
  ): Promise<NotificationDestination>;
  submit(
    channel: NotificationChannel,
    destination: NotificationDestination,
    templateId: string,
    templateVersion: string,
    parameters: Readonly<Record<string, unknown>>,
  ): Promise<NotificationProviderResult>;
}
