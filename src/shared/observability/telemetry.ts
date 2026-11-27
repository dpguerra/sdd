import {
  Context,
  ROOT_CONTEXT,
  defaultTextMapGetter,
  defaultTextMapSetter,
} from '@opentelemetry/api';
import { W3CTraceContextPropagator } from '@opentelemetry/core';
import { randomUUID } from 'node:crypto';
import { ValidationError } from '../application/errors/error-hierarchy';
import { redactSecrets } from '../application/validation/request-validation';

export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';
export type TraceCarrier = Record<string, string>;

const propagator = new W3CTraceContextPropagator();

export function resolveCorrelationId(incoming?: string): string {
  if (incoming === undefined) {
    return randomUUID();
  }
  if (!/^[A-Za-z0-9._:-]{1,128}$/.test(incoming)) {
    throw new ValidationError('Invalid correlation identifier.');
  }
  return incoming;
}

export function extractTraceContext(carrier: TraceCarrier): Context {
  return propagator.extract(ROOT_CONTEXT, carrier, defaultTextMapGetter);
}

export function injectTraceContext(
  context: Context,
  carrier: TraceCarrier,
): void {
  propagator.inject(context, carrier, defaultTextMapSetter);
}

export interface LogContext {
  readonly correlationId: string;
  readonly tenantId?: string;
  readonly userId?: string;
  readonly traceId?: string;
  readonly attributes?: Readonly<Record<string, unknown>>;
}

export interface LogSink {
  write(line: string): void;
}

export function createStructuredLogger(name: string, sink: LogSink) {
  return {
    log(level: LogLevel, message: string, context: LogContext): void {
      const record = {
        timestamp: new Date().toISOString(),
        level,
        logger: name,
        message,
        ...context,
      };
      sink.write(JSON.stringify(redactSecrets(record)));
    },
  };
}
