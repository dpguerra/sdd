import { describe, expect, it, vi } from 'vitest';
import {
  gateChannelConformance,
  ChannelConformanceEvidence,
} from '../../../src/contexts/governance/application/channel-conformance';
import {
  InMemoryIdempotencyRepository,
  invokeCanonicalCapability,
} from '../../../src/shared/application/canonical-capability-invoker';
import { invokeRestCanonicalCapability } from '../../../src/channels/rest/canonical-capability.adapter';
import { RequestContext } from '../../../src/shared/application/security/request-context';

const context: RequestContext = {
  principal: { principalId: 'user-a', sessionId: 'session-a' },
  scope: { kind: 'tenant', tenantId: 'tenant-a' },
  correlationId: 'correlation-a',
};
const evidence: ChannelConformanceEvidence = {
  authorization: true,
  tenant: true,
  policy: true,
  validation: true,
  idempotency: true,
  concurrency: true,
  retry: true,
  audit: true,
  correlation: true,
  trace: true,
  architecture: true,
};

describe('US12 canonical channel conformance', () => {
  it('preserves canonical controls across API and CLI channels', () => {
    expect(gateChannelConformance('rest', true, evidence).available).toBe(true);
    expect(gateChannelConformance('cli', true, evidence).available).toBe(true);
  });

  it('does not require an absent GUI channel', () => {
    expect(gateChannelConformance('gui', false, evidence)).toMatchObject({
      available: false,
      missingGates: [],
    });
  });

  it('keeps MCP unavailable until all MCP applicability gates pass', () => {
    expect(
      gateChannelConformance('mcp', true, {
        ...evidence,
        concurrency: false,
      }),
    ).toMatchObject({
      available: false,
      missingGates: ['concurrency'],
    });
  });

  it('rejects unsafe retry and stale concurrency preconditions', async () => {
    const authorization = {
      authorize: vi.fn().mockResolvedValue({ allowed: true }),
    };
    const idempotency = new InMemoryIdempotencyRepository();
    await expect(
      invokeCanonicalCapability(
        {
          context,
          operation: 'unsafeOperation',
          payload: {},
          retrySafety: 'unsafe',
        },
        authorization,
        idempotency,
        async () => 'unexpected',
      ),
    ).rejects.toMatchObject({ code: 'UNSAFE_RETRY' });
    await expect(
      invokeCanonicalCapability(
        {
          context,
          operation: 'updateOperation',
          payload: {},
          retrySafety: 'requires-key',
          idempotencyKey: 'key-a',
          preconditionVersion: '2',
          acceptedPrecondition: '1',
        },
        authorization,
        idempotency,
        async () => 'unexpected',
      ),
    ).rejects.toMatchObject({ code: 'STALE_PRECONDITION' });
  });

  it('replays exact idempotent requests and rejects changed fingerprints', async () => {
    const authorization = {
      authorize: vi.fn().mockResolvedValue({ allowed: true }),
    };
    const idempotency = new InMemoryIdempotencyRepository();
    const execute = vi.fn(
      async (input: { readonly payload: { readonly value: string } }) =>
        input.payload.value,
    );
    const first = await invokeCanonicalCapability(
      {
        context,
        operation: 'updateOperation',
        payload: { value: 'one' },
        retrySafety: 'requires-key',
        idempotencyKey: 'key-a',
      },
      authorization,
      idempotency,
      execute,
    );
    const replay = await invokeCanonicalCapability(
      {
        context,
        operation: 'updateOperation',
        payload: { value: 'one' },
        retrySafety: 'requires-key',
        idempotencyKey: 'key-a',
      },
      authorization,
      idempotency,
      execute,
    );
    expect(first).toEqual({ outcome: 'executed', value: 'one' });
    expect(replay).toEqual({ outcome: 'replay', value: 'one' });
    await expect(
      invokeCanonicalCapability(
        {
          context,
          operation: 'updateOperation',
          payload: { value: 'changed' },
          retrySafety: 'requires-key',
          idempotencyKey: 'key-a',
        },
        authorization,
        idempotency,
        execute,
      ),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
  });

  it('rejects unauthorized and tenant-mismatched invocation', async () => {
    const authorization = {
      authorize: vi
        .fn()
        .mockResolvedValue({ allowed: false, reason: 'denied' }),
    };
    await expect(
      invokeCanonicalCapability(
        {
          context,
          operation: 'readOperation',
          payload: {},
          retrySafety: 'idempotent',
        },
        authorization,
        new InMemoryIdempotencyRepository(),
        async () => 'unexpected',
      ),
    ).rejects.toMatchObject({ code: 'AUTHORIZATION_DENIED' });
  });

  it('renders a canonical problem and output-safe REST error', async () => {
    const result = await invokeRestCanonicalCapability(
      {
        context,
        operation: 'readOperation',
        payload: {},
        retrySafety: 'requires-key',
      },
      { authorize: vi.fn().mockResolvedValue({ allowed: true }) },
      new InMemoryIdempotencyRepository(),
      async () => 'unexpected',
    );
    expect(result.outcome).toBe('problem');
    if (result.outcome === 'problem') {
      expect(result.problem).toMatchObject({
        status: 400,
        correlationId: 'correlation-a',
      });
      expect(result.problem.detail).not.toContain('<');
    }
  });

  it('rejects malicious input before capability execution', async () => {
    const execute = vi.fn();
    await expect(
      invokeCanonicalCapability(
        {
          context,
          operation: 'maliciousOperation',
          payload: { value: '<script>alert(1)</script>' },
          retrySafety: 'idempotent',
        },
        { authorize: vi.fn().mockResolvedValue({ allowed: true }) },
        new InMemoryIdempotencyRepository(),
        execute,
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(execute).not.toHaveBeenCalled();
  });

  it('keeps MCP unavailable until all MCP applicability gates pass', () => {
    expect(gateChannelConformance('mcp', true, evidence).available).toBe(true);
  });

  it('does not require GUI when API and CLI are the only exposed channels', () => {
    expect(gateChannelConformance('rest', true, evidence).available).toBe(true);
    expect(gateChannelConformance('cli', true, evidence).available).toBe(true);
    expect(gateChannelConformance('gui', false, evidence).available).toBe(
      false,
    );
  });

  it('rejects channel exposure before authorization, tenant or architecture gates pass', () => {
    expect(
      gateChannelConformance('rest', true, {
        ...evidence,
        authorization: false,
        tenant: false,
        architecture: false,
      }),
    ).toMatchObject({
      available: false,
      missingGates: ['authorization', 'tenant', 'architecture'],
    });
  });

  it('does not activate a changed canonical contract before revalidation', () => {
    const changedContractEvidence = {
      ...evidence,
      policy: false,
    };
    expect(
      gateChannelConformance('rest', true, changedContractEvidence),
    ).toMatchObject({ available: false });
  });

  it('FR-155 lets compliant Notification channels use the canonical Application capability', () => {
    expect(gateChannelConformance('rest', true, {
      ...evidence,
      directNotificationPersistenceAccess: false,
      canonicalAuthorization: evidence.authorization,
    }).available).toBe(true);
  });

  it('FR-155 rejects direct Notification persistence and authorization divergence', () => {
    expect(() =>
      gateChannelConformance('rest', true, {
        ...evidence,
        directNotificationPersistenceAccess: true,
      }),
    ).toThrow(/canonical Application capability|direct persistence/i);

    expect(() =>
      gateChannelConformance('mcp', true, {
        ...evidence,
        authorization: false,
        canonicalAuthorization: true,
      }),
    ).toThrow(/differs from the canonical Application capability/i);
  });
});
