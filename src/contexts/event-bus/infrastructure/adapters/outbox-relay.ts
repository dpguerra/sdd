import { relayCommittedOutbox } from '../../application/deliver-integration-event';
import { EventDeliveryPolicy, nextExponentialBackoff } from '../../application/delivery-policy';
import { RelayOutboxPort } from '../../application/ports/outbox';
import { OutboxRelayPort } from '../../application/ports/outbox-relay';
import { RabbitMqEventBusAdapter } from './rabbitmq-event-bus-adapter';

export class OutboxRelay implements OutboxRelayPort {
  private running = false;
  private loop: Promise<void> | null = null;
  private wake: (() => void) | null = null;
  private abort: AbortController | null = null;

  constructor(
    private readonly outbox: RelayOutboxPort,
    private readonly broker: RabbitMqEventBusAdapter,
    private readonly policy: EventDeliveryPolicy,
  ) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.abort = new AbortController();
    this.loop = this.run(this.abort.signal);
  }

  async stop(): Promise<void> {
    this.running = false;
    this.abort?.abort();
    this.wake?.();
    this.broker.abort();
    if (this.loop !== null) await this.loop;
    await this.broker.close();
    this.loop = null;
    this.abort = null;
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

  private async run(signal: AbortSignal): Promise<void> {
    let failures = 0;
    while (this.running) {
      let delay = this.policy.initialBackoffMs;
      let failedAttempt: number | undefined;
      try {
        if (!this.broker.isConnected()) {
          await this.broker.close();
          await this.broker.connect();
        }
        if (!this.running) break;
        await relayCommittedOutbox(this.outbox, this.broker, () => new Date().toISOString(), this.policy, {
          signal,
          onPublishFailure: async ({ entry, claimToken }) => {
            const result = await this.outbox.recordFailure(entry.id, claimToken, this.policy.maxAttempts);
            if (result === null) return;
            failedAttempt = result.attemptCount;
            if (result.status === 'failed') {
              console.error('Outbox entry failed permanently:', entry.id, 'attempts:', result.attemptCount);
            }
          },
        });
        failures = 0;
      } catch (error: unknown) {
        if (signal.aborted) {
          if (!(error instanceof Error && error.name === 'AbortError')) {
            console.error('Outbox relay failed during shutdown:', error instanceof Error ? error.name : 'UnknownFailure');
          }
          break;
        }
        failures = Math.min(failures + 1, this.policy.maxAttempts);
        console.error('Outbox relay failed:', error instanceof Error ? error.name : 'UnknownFailure');
        delay = nextExponentialBackoff(this.policy, failedAttempt ?? failures);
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
