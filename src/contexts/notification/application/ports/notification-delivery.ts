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

export class InMemoryNotificationDeliveryPort implements NotificationDeliveryPort {
  async resolveDestination(
    recipientRef: string,
    scope: 'tenant' | 'platform',
    tenantId: string | null,
  ): Promise<NotificationDestination> {
    return Object.freeze({
      logicalRecipientRef: recipientRef,
      destinationRef: `opaque:${recipientRef}`,
      classification: 'internal',
      tenantId: scope === 'tenant' ? tenantId : null,
    });
  }

  async submit(
    channel: NotificationChannel,
    destination: NotificationDestination,
    templateId: string,
    templateVersion: string,
    parameters: Readonly<Record<string, unknown>>,
  ): Promise<NotificationProviderResult> {
    if (
      channel !== 'EMAIL' ||
      !destination.destinationRef ||
      !templateId ||
      !templateVersion ||
      Object.keys(parameters).some((key) => key.trim().length === 0)
    ) {
      return {
        status: 'terminal_failure',
        evidenceRef: 'provider-neutral-validation',
        normalizedOutcome: 'invalid_delivery_request',
      };
    }
    return {
      status: 'queued',
      evidenceRef: 'provider-neutral-queue',
      normalizedOutcome: 'queued',
    };
  }
}
