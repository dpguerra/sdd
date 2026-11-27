import { describe, expect, it, vi } from 'vitest';
import { trace } from '@opentelemetry/api';
import { registerContexts } from '../../src/shared/application/composition/register-contexts';
import {
  AuthenticationError,
  AuthorizationError,
  ValidationError,
} from '../../src/shared/application/errors/error-hierarchy';
import {
  AuthorizationPort,
  RequestContext,
  requireAuthorization,
  tenantScope,
} from '../../src/shared/application/security/request-context';
import {
  encodeHtmlText,
  redactSecrets,
  requireNonBlank,
} from '../../src/shared/application/validation/request-validation';
import {
  requireActiveSession,
  SessionStatusPort,
} from '../../src/contexts/identity-access/application/ports/session-status';
import {
  createStructuredLogger,
  extractTraceContext,
  injectTraceContext,
  resolveCorrelationId,
} from '../../src/shared/observability/telemetry';

describe('foundation boundaries', () => {
  it('rejects duplicate context names and modules', () => {
    const module = {};
    expect(() =>
      registerContexts([
        { name: 'one', module },
        { name: 'two', module },
      ]),
    ).toThrow(ValidationError);
    expect(() =>
      registerContexts([
        { name: 'one', module: {} },
        { name: 'one', module: {} },
      ]),
    ).toThrow(ValidationError);
  });

  it('validates input and encodes HTML text without modifying JSON data', () => {
    expect(requireNonBlank('tenant-a', 'tenantId')).toBe('tenant-a');
    expect(() => requireNonBlank('  ', 'tenantId')).toThrow(ValidationError);
    expect(encodeHtmlText(`<img src="x" onerror='bad'>&`)).toBe(
      '&lt;img src=&quot;x&quot; onerror=&#39;bad&#39;&gt;&amp;',
    );
  });

  it('redacts nested secret keys and bearer or query credentials', () => {
    expect(
      redactSecrets({
        authorization: 'Bearer value',
        nested: [{ password: 'value', detail: 'token=value&next=ok' }],
        message: 'Bearer value',
      }),
    ).toEqual({
      authorization: '[REDACTED]',
      nested: [{ password: '[REDACTED]', detail: 'token=[REDACTED]&next=ok' }],
      message: 'Bearer [REDACTED]',
    });
    const cyclic: { self?: unknown } = {};
    cyclic.self = cyclic;
    expect(() => redactSecrets(cyclic)).toThrow(ValidationError);
  });

  it('denies missing scope and explicit policy denials; dependency failures propagate', async () => {
    const request: RequestContext = {
      principal: { principalId: 'user-a', sessionId: 'session-a' },
      scope: tenantScope('tenant-a'),
      correlationId: 'request-a',
    };
    const policy: AuthorizationPort = {
      authorize: vi
        .fn()
        .mockResolvedValue({ allowed: false, reason: 'denied' }),
    };
    await expect(requireAuthorization(policy, request, 'read')).rejects.toThrow(
      AuthorizationError,
    );
    expect(() => tenantScope(' ')).toThrow(ValidationError);
    const unavailable: AuthorizationPort = {
      authorize: vi.fn().mockRejectedValue(new Error('policy unavailable')),
    };
    await expect(
      requireAuthorization(unavailable, request, 'read'),
    ).rejects.toThrow('policy unavailable');
    const allowed: AuthorizationPort = {
      authorize: vi.fn().mockResolvedValue({ allowed: true }),
    };
    await expect(
      requireAuthorization(allowed, request, 'read'),
    ).resolves.toBeUndefined();
    await expect(
      Reflect.apply(requireAuthorization, undefined, [
        allowed,
        { ...request, scope: { kind: 'unexpected' } },
        'read',
      ]),
    ).rejects.toThrow(AuthorizationError);
  });

  it('rejects inactive, mismatched and unavailable sessions', async () => {
    const active: SessionStatusPort = {
      getStatus: vi
        .fn()
        .mockResolvedValue({ status: 'active', principalId: 'user-a' }),
    };
    await expect(
      requireActiveSession(active, 'session-a', 'user-a'),
    ).resolves.toBeUndefined();
    const revoked: SessionStatusPort = {
      getStatus: vi.fn().mockResolvedValue({ status: 'revoked' }),
    };
    await expect(
      requireActiveSession(revoked, 'session-a', 'user-a'),
    ).rejects.toThrow(AuthenticationError);
    const wrongPrincipal: SessionStatusPort = {
      getStatus: vi
        .fn()
        .mockResolvedValue({ status: 'active', principalId: 'user-b' }),
    };
    await expect(
      requireActiveSession(wrongPrincipal, 'session-a', 'user-a'),
    ).rejects.toThrow(AuthenticationError);
    const unavailable: SessionStatusPort = {
      getStatus: vi
        .fn()
        .mockRejectedValue(new Error('session store unavailable')),
    };
    await expect(
      requireActiveSession(unavailable, 'session-a', 'user-a'),
    ).rejects.toThrow('session store unavailable');
  });

  it('propagates W3C trace context and emits redacted structured logs', () => {
    expect(resolveCorrelationId()).toMatch(/^[a-f0-9-]{36}$/);
    expect(resolveCorrelationId('request-a')).toBe('request-a');
    expect(() => resolveCorrelationId('')).toThrow(ValidationError);
    const traceparent =
      '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01';
    const extracted = extractTraceContext({ traceparent });
    expect(trace.getSpanContext(extracted)?.traceId).toBe(
      '4bf92f3577b34da6a3ce929d0e0e4736',
    );
    const outgoing: Record<string, string> = {};
    injectTraceContext(extracted, outgoing);
    expect(outgoing.traceparent).toBe(traceparent);

    const write = vi.fn();
    createStructuredLogger('test', { write }).log('INFO', 'request complete', {
      correlationId: 'request-a',
      tenantId: 'tenant-a',
      traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
      attributes: { password: 'not-for-logs' },
    });
    expect(write).toHaveBeenCalledOnce();
    const line: unknown = JSON.parse(String(write.mock.calls[0]?.[0]));
    expect(line).toMatchObject({
      level: 'INFO',
      correlationId: 'request-a',
      tenantId: 'tenant-a',
      traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
      attributes: { password: '[REDACTED]' },
    });
  });
});
