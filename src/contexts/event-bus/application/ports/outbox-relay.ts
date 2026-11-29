export interface OutboxRelayPort {
  start(): void;
  stop(): Promise<void>;
}
