import amqp, { ConfirmChannel, ChannelModel } from 'amqplib';
import { ValidationError } from '../../../../shared/application/errors/error-hierarchy';
import {
  EventBusPort,
  EventSubscription,
  PublishResult,
} from '../../application/ports/event-bus';
import { EventDeliveryPolicy } from '../../application/delivery-policy';

export interface RabbitMqTopology {
  readonly exchange: string;
  readonly deadLetterExchange: string;
  readonly subscribers: readonly EventSubscription[];
}

export class RabbitMqEventBusAdapter implements EventBusPort {
  private connection: ChannelModel | null = null;
  private channel: ConfirmChannel | null = null;

  constructor(
    private readonly url: string,
    private readonly topology: RabbitMqTopology,
    private readonly policy: EventDeliveryPolicy,
  ) {}

  async connect(): Promise<void> {
    if (!this.url.trim()) {
      throw new ValidationError('RabbitMQ URL is required.');
    }
    let lastError: unknown;
    for (let attempt = 1; attempt <= this.policy.maxAttempts; attempt++) {
      try {
        this.connection = await amqp.connect(this.url);
        break;
      } catch (error) {
        lastError = error;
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
    this.channel = await this.connection.createConfirmChannel();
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
    if (!this.channel) throw new ValidationError('RabbitMQ is not connected.');
    const routingKey = String(event.eventType);
    const body = Buffer.from(JSON.stringify(event));
    await this.channel.publish(this.topology.exchange, routingKey, body, {
      persistent: true,
      correlationId: String(event.correlationId),
      headers: { tenantId: String(event.tenantId) },
    });
    await this.channel.waitForConfirms();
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
    return 'registered';
  }

  async revoke(subscriptionId: string): Promise<'revoked' | 'not_found'> {
    if (!this.channel) throw new ValidationError('RabbitMQ is not connected.');
    const queue = `event.revoke.${subscriptionId}`;
    const result = await this.channel.checkQueue(queue).catch(() => null);
    return result ? 'revoked' : 'not_found';
  }

  async close(): Promise<void> {
    await this.channel?.close();
    await this.connection?.close();
  }
}
