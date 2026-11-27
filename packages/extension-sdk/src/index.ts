import { randomUUID } from 'node:crypto';

export interface SdkTenantContext {
  readonly tenantId: string;
  readonly correlationId: string;
  readonly traceId: string;
}

export interface IntegrationEventDescriptor {
  readonly eventType: string;
  readonly schemaVersion: string;
  readonly sourceModuleId: string;
}

export interface IntegrationEventEnvelope {
  readonly eventId: string;
  readonly tenantId: string;
  readonly correlationId: string;
  readonly eventType: string;
  readonly schemaVersion: string;
  readonly sourceModuleId: string;
  readonly data: Readonly<Record<string, unknown>>;
  readonly metadata: Readonly<{
    traceId: string;
  }>;
}

export interface CanonicalSdkCapability {
  readonly contractVersion: string;
  readonly operationId: string;
  readonly capabilityId: string;
  readonly tenantRequirement: 'tenant' | 'platform';
  readonly authorizationAction: string;
}

export interface SdkConfiguration {
  readonly key: string;
  readonly value: string;
}

export interface SdkLogEntry {
  readonly level: 'debug' | 'info' | 'warn' | 'error';
  readonly message: string;
  readonly correlationId: string;
  readonly traceId: string;
}

export function createSdkContext(input: SdkTenantContext): SdkTenantContext {
  if (
    !input.tenantId.trim() ||
    !input.correlationId.trim() ||
    !input.traceId.trim()
  ) {
    throw new Error('SDK tenant, correlation and trace context are required.');
  }
  return Object.freeze({ ...input });
}

export function createIntegrationEventEnvelope(
  context: SdkTenantContext,
  descriptor: IntegrationEventDescriptor,
  data: Readonly<Record<string, unknown>>,
): IntegrationEventEnvelope {
  const snapshot = createSdkContext(context);
  if (
    !/^[a-z][a-z0-9_-]*\.[A-Z][A-Za-z0-9]*$/.test(descriptor.eventType) ||
    !/^\d+\.\d+\.\d+$/.test(descriptor.schemaVersion) ||
    !descriptor.sourceModuleId.trim()
  ) {
    throw new Error('SDK event contract metadata is invalid.');
  }
  return Object.freeze({
    eventId: randomUUID(),
    tenantId: snapshot.tenantId,
    correlationId: snapshot.correlationId,
    eventType: descriptor.eventType,
    schemaVersion: descriptor.schemaVersion,
    sourceModuleId: descriptor.sourceModuleId,
    data: Object.freeze({ ...data }),
    metadata: Object.freeze({ traceId: snapshot.traceId }),
  });
}

const consumedDeliveries = new Set<string>();

export function consumeIntegrationEventOnce<TResult>(
  event: IntegrationEventEnvelope,
  deliveryIdentity: string,
  operation: () => TResult,
): Readonly<{ applied: boolean; result: TResult | null }> {
  const key = `${event.tenantId}:${event.eventId}:${deliveryIdentity}`;
  if (consumedDeliveries.has(key)) {
    return Object.freeze({ applied: false, result: null });
  }
  consumedDeliveries.add(key);
  return Object.freeze({ applied: true, result: operation() });
}

export function createConfiguration(key: string, value: string): SdkConfiguration {
  if (!key.trim()) throw new Error('SDK configuration key is required.');
  return Object.freeze({ key, value });
}

export function createSdkLogEntry(
  level: SdkLogEntry['level'],
  message: string,
  context: SdkTenantContext,
): SdkLogEntry {
  const snapshot = createSdkContext(context);
  if (!message.trim()) throw new Error('SDK log message is required.');
  return Object.freeze({
    level,
    message,
    correlationId: snapshot.correlationId,
    traceId: snapshot.traceId,
  });
}

export interface AuthoritativeApplicationSubscriberInput {
  readonly applicationCapabilityId: string;
  readonly tenantId: string;
  readonly correlationId: string;
  readonly traceId: string;
  readonly eventId: string;
}

export function routeSubscriberToApplication(
  input: AuthoritativeApplicationSubscriberInput,
): Readonly<{
  capabilityId: string;
  tenantId: string;
  correlationId: string;
  traceId: string;
  eventId: string;
  persistenceShortcutUsed: false;
}> {
  if (
    !input.applicationCapabilityId.trim() ||
    !input.tenantId.trim() ||
    !input.correlationId.trim() ||
    !input.traceId.trim() ||
    !input.eventId.trim()
  ) {
    throw new Error('SDK subscriber application routing context is incomplete.');
  }
  return Object.freeze({
    capabilityId: input.applicationCapabilityId,
    tenantId: input.tenantId,
    correlationId: input.correlationId,
    traceId: input.traceId,
    eventId: input.eventId,
    persistenceShortcutUsed: false,
  });
}
