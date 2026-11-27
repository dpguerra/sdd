import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createSdkLogEntry,
  createConfiguration,
  createSdkContext,
} from '../../../packages/extension-sdk/src/index';
import {
  createGovernedSdkApiAdapter,
  createGovernedSdkEventAdapter,
  renderStandaloneExtensionScaffold,
} from '../../../packages/extension-sdk/src/scaffold/standalone-extension';

describe('extension SDK type surface', () => {
  it('builds the independently declared extension SDK package', () => {
    const result = spawnSync(
      process.execPath,
      [
        resolve('node_modules/typescript/bin/tsc'),
        '--noEmit',
        '-p',
        resolve('packages/extension-sdk/tsconfig.json'),
      ],
      { encoding: 'utf8', shell: false },
    );
    expect(result.status, result.stdout + result.stderr).toBe(0);
  });

  it('exports typed configuration, logging and tenant trace context', () => {
    const context = createSdkContext({
      tenantId: 'tenant-a',
      correlationId: 'correlation-a',
      traceId: 'trace-a',
    });
    expect(createConfiguration('feature.enabled', 'true')).toEqual({
      key: 'feature.enabled',
      value: 'true',
    });
    expect(createSdkLogEntry('info', 'extension started', context)).toMatchObject({
      correlationId: 'correlation-a',
      traceId: 'trace-a',
      level: 'info',
    });
  });

  it('renders a standalone scaffold without broker or Core-private imports', () => {
    const files = renderStandaloneExtensionScaffold({
      moduleId: 'orders',
      contractVersion: '1.0.0',
    });
    const content = files.map((file) => file.content).join('\n');
    expect(content).toContain('@foundation/extension-sdk');
    expect(content).toContain('orders.Changed');
    expect(content).not.toContain('amqplib');
    expect(content).not.toContain('src/contexts');

    expect(() =>
      renderStandaloneExtensionScaffold({
        moduleId: 'Orders',
        contractVersion: 'latest',
      }),
    ).toThrow();
  });

  it('routes SDK API and Event calls through governed module adapters', () => {
    const api = createGovernedSdkApiAdapter('orders', '1.0.0');
    expect(api.invoke('1.0.0', 'GetOrder', 'tenant-a')).toBe(
      'orders.GetOrder@1.0.0:tenant-a',
    );
    expect(() => api.invoke('2.0.0', 'GetOrder', 'tenant-a')).toThrow(
      /Unsupported canonical API contract version/,
    );

    const events = createGovernedSdkEventAdapter('orders', '1.0.0');
    expect(events.publish('tenant-a', 'correlation-a', 'trace-a')).toMatchObject({
      tenantId: 'tenant-a',
      correlationId: 'correlation-a',
      traceId: 'trace-a',
    });
    expect(() => events.publish('', 'correlation-a', 'trace-a')).toThrow(
      /Governed Event context is incomplete/,
    );
  });

  it('compiles positive standalone SDK fixtures', () => {
    const result = spawnSync(
      process.execPath,
      [
        resolve('node_modules/typescript/bin/tsc'),
        '--noEmit',
        '-p',
        resolve('tests/fixtures/extension-sdk/positive/tsconfig.json'),
      ],
      { encoding: 'utf8', shell: false },
    );
    expect(result.status, result.stdout + result.stderr).toBe(0);
  });

  it('rejects incompatible negative SDK fixtures at static validation', () => {
    const result = spawnSync(
      process.execPath,
      [
        resolve('node_modules/typescript/bin/tsc'),
        '--noEmit',
        '-p',
        resolve('tests/fixtures/extension-sdk/negative/tsconfig.json'),
      ],
      { encoding: 'utf8', shell: false },
    );
    expect(result.status).not.toBe(0);
    expect(result.stderr + result.stdout).toMatch(/error TS|not assignable|missing/i);
  });
});
