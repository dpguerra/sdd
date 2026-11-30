import amqp, { ConfirmChannel, ChannelModel } from 'amqplib';
import { createHash } from 'node:crypto';
import { InfrastructureError, ValidationError } from '../../../../shared/application/errors/error-hierarchy';
import {
  EventBusPort,
  EventSubscription,
  PublishResult,
} from '../../application/ports/event-bus';
import { EventDeliveryPolicy } from '../../application/delivery-policy';

export const integrationEventExchange = 'platform.integration-events';
export const integrationEventDeadLetterExchange = 'platform.integration-events.dead-letter';

export function tenantEventRoutingKey(tenantId: string, eventType: string): string {
  const tenantKey = createHash('sha256').update(tenantId).digest('hex');
  return `tenant.${tenantKey}.${eventType}`;
}

export interface RabbitMqTopology {
  readonly exchange: string;
  readonly deadLetterExchange: string;
  readonly subscribers: readonly EventSubscription[];
}

export class RabbitMqEventBusAdapter implements EventBusPort {
  private connection: ChannelModel | null = null;
  private channel: ConfirmChannel | null = null;
  private connectionAbort: AbortController | null = null;
  private abortedClose: Promise<void> | null = null;

  constructor(
    private readonly url: string,
    private readonly topology: RabbitMqTopology,
    private readonly policy: EventDeliveryPolicy,
  ) {}

  async connect(): Promise<void> {
    if (!this.url.trim()) {
      throw new ValidationError('RabbitMQ URL is required.');
    }
    const controller = new AbortController();
    this.connectionAbort = controller;
    let lastError: unknown;
    for (let attempt = 1; attempt <= this.policy.maxAttempts; attempt++) {
      try {
        this.connection = await amqp.connect(this.url, { signal: controller.signal });
        break;
      } catch (error) {
        lastError = error;
        if (controller.signal.aborted) throw error;
        if (attempt < this.policy.maxAttempts) {
          const delay = Math.min(
            this.policy.initialBackoffMs * 2 ** (attempt - 1),
            this.policy.maxBackoffMs,
          );
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
    }
    if (this.connection === null) {
      throw lastError instanceof Error
        ? lastError
        : new ValidationError('RabbitMQ connection retry exhausted.');
    }
    const connection = this.connection;
    connection.on('error', (error: Error) => {
      if (controller.signal.aborted && error.name === 'AbortError') return;
      console.error('RabbitMQ connection error:', error.name);
    });
    connection.on('close', () => {
      if (this.connection === connection) {
        this.connection = null;
        this.channel = null;
      }
    });
    this.channel = await connection.createConfirmChannel();
    const channel = this.channel;
    channel.on('error', (error: Error) => {
      console.error('RabbitMQ channel error:', error.name);
    });
    channel.on('close', () => {
      if (this.channel === channel) this.channel = null;
    });
    await this.channel.assertExchange(this.topology.exchange, 'topic', {
      durable: true,
    });
    await this.channel.assertExchange(
      this.topology.deadLetterExchange,
      'direct',
      {
        durable: true,
      },
    );
    for (const subscription of this.topology.subscribers) {
      const queue = `event.${subscription.subscriberModuleId}.${subscription.tenantId}.${subscription.handlerId}`;
      const deadLetterQueue = `${queue}.dead-letter`;
      await this.channel.assertQueue(queue, {
        durable: true,
        deadLetterExchange: this.topology.deadLetterExchange,
        deadLetterRoutingKey: deadLetterQueue,
      });
      await this.channel.bindQueue(
        queue,
        this.topology.exchange,
        subscription.eventType,
      );
      await this.channel.bindQueue(
        queue,
        this.topology.exchange,
        tenantEventRoutingKey(subscription.tenantId, subscription.eventType),
      );
      await this.channel.assertQueue(deadLetterQueue, {
        durable: true,
        expires: this.policy.deadLetterRetentionMs,
      });
      await this.channel.bindQueue(
        deadLetterQueue,
        this.topology.deadLetterExchange,
        deadLetterQueue,
      );
    }
  }

  async publish(event: unknown): Promise<PublishResult> {
    if (
      typeof event === 'object' &&
      event !== null &&
      'event_type' in event && typeof event.event_type === 'string' &&
      'tenant_id' in event && typeof event.tenant_id === 'string' && event.tenant_id.trim() &&
      'event_id' in event && typeof event.event_id === 'string' &&
      'metadata' in event && typeof event.metadata === 'object' && event.metadata !== null &&
      'correlation_id' in event.metadata && typeof event.metadata.correlation_id === 'string'
    ) {
      const channel = this.channel;
      if (!channel) throw new ValidationError('RabbitMQ is not connected.');
      const eventId = event.event_id;
      const tenantId = event.tenant_id;
      const correlationId = event.metadata.correlation_id;
      channel.publish(
        this.topology.exchange,
        tenantEventRoutingKey(tenantId, event.event_type),
        Buffer.from(JSON.stringify(event)),
        { persistent: true, correlationId, headers: { tenantId } },
      );
      await this.waitForConfirmation(channel);
      return { outcome: 'accepted', eventId, tenantId, correlationId };
    }
    if (
      typeof event !== 'object' ||
      event === null ||
      !('eventType' in event) ||
      !('tenantId' in event) ||
      !('eventId' in event) ||
      !('correlationId' in event)
    ) {
      throw new ValidationError('Integration Event envelope is invalid.');
    }
    if (String(event.tenantId).trim().length === 0) {
      throw new ValidationError('Integration Event tenant is required.');
    }
    const channel = this.channel;
    if (!channel) throw new ValidationError('RabbitMQ is not connected.');
    const routingKey = String(event.eventType);
    const body = Buffer.from(JSON.stringify(event));
    await channel.publish(this.topology.exchange, routingKey, body, {
      persistent: true,
      correlationId: String(event.correlationId),
      headers: { tenantId: String(event.tenantId) },
    });
    await this.waitForConfirmation(channel);
    return {
      outcome: 'accepted',
      eventId: String(event.eventId),
      tenantId: String(event.tenantId),
      correlationId: String(event.correlationId),
    };
  }

  async subscribe(
    subscription: EventSubscription,
  ): Promise<'registered' | 'duplicate'> {
    if (!this.channel) throw new ValidationError('RabbitMQ is not connected.');
    const queue = `event.${subscription.subscriberModuleId}.${subscription.tenantId}.${subscription.handlerId}`;
    await this.channel.assertQueue(queue, { durable: true });
    await this.channel.bindQueue(
      queue,
      this.topology.exchange,
      subscription.eventType,
    );
    await this.channel.bindQueue(
      queue,
      this.topology.exchange,
      tenantEventRoutingKey(subscription.tenantId, subscription.eventType),
    );
    return 'registered';
  }

  private async waitForConfirmation(channel: ConfirmChannel): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        channel.waitForConfirms(),
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => reject(new InfrastructureError(
            'RabbitMQ publisher confirmation timed out.',
            'RABBITMQ_CONFIRMATION_TIMEOUT',
          )), this.policy.confirmationTimeoutMs);
        }),
      ]);
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }

  async revoke(subscriptionId: string): Promise<'revoked' | 'not_found'> {
    if (!this.channel) throw new ValidationError('RabbitMQ is not connected.');
    const queue = `event.revoke.${subscriptionId}`;
    const result = await this.channel.checkQueue(queue).catch(() => null);
    return result ? 'revoked' : 'not_found';
  }

  async close(): Promise<void> {
    const channel = this.channel;
    const connection = this.connection;
    const abortedClose = this.abortedClose;
    this.channel = null;
    this.connection = null;
    this.connectionAbort = null;
    this.abortedClose = null;
    if (abortedClose !== null) {
      await abortedClose;
      return;
    }
    try {
      await channel?.close();
    } finally {
      await connection?.close();
    }
  }

  abort(): void {
    if (this.connectionAbort === null || this.connectionAbort.signal.aborted) return;
    if (this.connection !== null) {
      const connection = this.connection;
      this.abortedClose = new Promise<void>((resolve) => connection.once('close', resolve));
    }
    this.connectionAbort.abort();
  }

  isConnected(): boolean {
    return this.connection !== null && this.channel !== null;
  }
}
