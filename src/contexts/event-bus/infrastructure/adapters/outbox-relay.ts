import { relayCommittedOutbox } from '../../application/deliver-integration-event';
import { EventDeliveryPolicy, nextExponentialBackoff } from '../../application/delivery-policy';
import { OutboxPort } from '../../application/ports/outbox';
import { OutboxRelayPort } from '../../application/ports/outbox-relay';
import { RabbitMqEventBusAdapter } from './rabbitmq-event-bus-adapter';

export class OutboxRelay implements OutboxRelayPort {
  private running = false;
  private loop: Promise<void> | null = null;
  private wake: (() => void) | null = null;

  constructor(
    private readonly outbox: OutboxPort,
    private readonly broker: RabbitMqEventBusAdapter,
    private readonly policy: EventDeliveryPolicy,
  ) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.loop = this.run();
  }

  async stop(): Promise<void> {
    this.running = false;
    this.wake?.();
    if (this.loop !== null) await this.loop;
    await this.broker.close();
    this.loop = null;
  }

  private async wait(delay: number): Promise<void> {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        this.wake = null;
        resolve();
      }, delay);
      this.wake = () => {
        clearTimeout(timer);
        this.wake = null;
        resolve();
      };
    });
  }

  private async run(): Promise<void> {
    let failures = 0;
    while (this.running) {
      let delay = this.policy.initialBackoffMs;
      try {
        if (!this.broker.isConnected()) {
          await this.broker.close();
          await this.broker.connect();
        }
        if (!this.running) break;
        await relayCommittedOutbox(this.outbox, this.broker, () => new Date().toISOString());
        failures = 0;
      } catch (error: unknown) {
        failures = Math.min(failures + 1, this.policy.maxAttempts);
        console.error('Outbox relay failed:', error instanceof Error ? error.name : 'UnknownFailure');
        delay = nextExponentialBackoff(this.policy, failures);
        try {
          await this.broker.close();
        } catch (closeError: unknown) {
          console.error('Outbox broker close failed:', closeError instanceof Error ? closeError.name : 'UnknownFailure');
        }
      }
      if (this.running) await this.wait(delay);
    }
  }
}
