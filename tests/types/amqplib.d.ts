declare module 'amqplib' {
  export interface ConsumeMessage {
    content: Buffer;
    fields: Record<string, unknown>;
    properties: { headers?: Record<string, unknown>; correlationId?: string };
  }
  export interface ConfirmChannel {
    assertExchange(
      exchange: string,
      type: string,
      options?: Record<string, unknown>,
    ): Promise<unknown>;
    assertQueue(
      queue: string,
      options?: Record<string, unknown>,
    ): Promise<{ queue: string; messageCount: number }>;
    bindQueue(
      queue: string,
      source: string,
      pattern: string,
      args?: Record<string, unknown>,
    ): Promise<unknown>;
    publish(
      exchange: string,
      routingKey: string,
      content: Buffer,
      options?: Record<string, unknown>,
    ): boolean;
    waitForConfirms(): Promise<void>;
    consume(
      queue: string,
      callback: (message: ConsumeMessage | null) => void,
      options?: Record<string, unknown>,
    ): Promise<unknown>;
    ack(message: ConsumeMessage): void;
    nack(message: ConsumeMessage, allUpTo?: boolean, requeue?: boolean): void;
    checkQueue(queue: string): Promise<{ queue: string; messageCount: number }>;
    close(): Promise<void>;
  }
  export interface ChannelModel {
    createConfirmChannel(): Promise<ConfirmChannel>;
    close(): Promise<void>;
  }
  export type Channel = ConfirmChannel;
  export function connect(url: string): Promise<ChannelModel>;
  const amqp: { connect(url: string): Promise<ChannelModel> };
  export default amqp;
}
