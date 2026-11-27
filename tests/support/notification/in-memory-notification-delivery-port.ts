import {
  NotificationChannel,
  NotificationDestination,
  NotificationProviderResult,
  NotificationDeliveryPort,
} from '../../../src/contexts/notification/application/ports/notification-delivery';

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
