import { describe, expect, it, vi } from 'vitest';
import {
  registerPublication,
  revalidateApplicationCapability,
  withdrawPublication,
  updatePublication,
  disablePublication,
  PublicationDependencies,
  PublicationRequest,
} from '../../../src/contexts/api-publication/application/publication-service';
import { RequestContext } from '../../../src/shared/application/security/request-context';
import { GatewayRoutePublication } from '../../../src/contexts/api-publication/domain/gateway-route-publication';

const context: RequestContext = {
  principal: { principalId: 'operator-a', sessionId: 'session-a' },
  scope: { kind: 'platform' },
  correlationId: 'correlation-a',
};

const request: PublicationRequest = {
  id: 'route-a',
  moduleId: 'module-a',
  moduleInstallationId: 'installation-a',
  canonicalDeclaration: {
    id: 'api-a',
    moduleId: 'module-a',
    contractName: 'ModuleAApi',
    contractVersion: '1.0.0',
    machineReadableContract: 'urn:module:module-a:contract:1.0.0',
    compatibilityRule: 'additive',
    requestSemantics: 'canonical',
    responseSemantics: 'canonical',
    businessErrorSemantics: 'problem',
    authenticationRequirement: true,
    authorizationRequirement: true,
    tenantRequirement: 'tenant',
    observabilityRequirement: true,
  },
  operations: [
    {
      id: 'operation-a',
      canonicalApiDeclarationId: 'api-a',
      operationName: 'getModuleA',
      availabilityScope: 'tenant-scoped',
      compatibilityRule: 'additive',
      authenticationRequirement: true,
      authorizationRequirement: true,
      tenantRequirement: 'tenant',
      observabilityRequirement: true,
    },
  ],
  operationId: 'getModuleA',
  routePublicationMetadataId: 'metadata-a',
  gateEvidence: {
    contract: true,
    architecture: true,
    security: true,
    authorization: true,
    tenant: true,
    channel: true,
  },
  configuration: { contractVersion: '1.0.0' },
  routeMetadata: {
    contractVersion: '1.0.0',
    publicationIntent: 'tenant-scoped',
    edgeAuthenticationRequired: true,
    trafficPolicy: 'rate-limit',
    requestSizeLimitBytes: 1024,
    abusiveTrafficProtection: 'enabled',
    corsPolicy: 'deny',
    observability: { correlation: true, trace: true },
    compatibilityMetadata: ['1.0.0'],
  },
  capabilityAvailable: true,
};

function dependencies(outcome: 'accepted' | 'unavailable' | 'failed') {
  const routes = new Map<string, GatewayRoutePublication>();
  return {
    routes,
    deps: {
      authorization: {
        authorize: vi.fn().mockResolvedValue({ allowed: true }),
      },
      gateway: {
        register: vi.fn().mockResolvedValue({
          outcome,
          lastValidatedConfiguration: { contractVersion: '1.0.0' },
        }),
        update: vi.fn().mockResolvedValue({ outcome }),
        disable: vi.fn().mockResolvedValue({ outcome }),
        withdraw: vi.fn().mockResolvedValue({ outcome }),
        revalidate: vi.fn().mockResolvedValue({ outcome }),
      },
      store: {
        get: vi.fn(async (id: string) => routes.get(id) ?? null),
        save: vi.fn(async (route: GatewayRoutePublication) => {
          routes.set(route.id, route);
        }),
      },
      clock: { now: () => '2026-11-27T00:00:00Z' },
    } as unknown as PublicationDependencies,
  };
}

describe('US11 Gateway control-plane outage', () => {
  it('preserves last validated route state when control plane is unavailable', async () => {
    const { deps } = dependencies('accepted');
    const route = await registerPublication(context, request, deps);
    (
      deps.gateway.update as unknown as {
        mockResolvedValueOnce: (value: unknown) => unknown;
      }
    ).mockResolvedValueOnce({ outcome: 'unavailable' });
    const updated = await updatePublication(
      context,
      route.id,
      { contractVersion: '1.1.0' },
      deps,
    );
    expect(updated.status).toBe('incomplete');
    expect(updated.controlPlaneStatus).toBe('unavailable');
    expect(updated.lastValidatedConfiguration).toEqual({
      contractVersion: '1.0.0',
    });
  });

  it('fails closed after application capability or authorization becomes unavailable', async () => {
    const { deps } = dependencies('accepted');
    const route = await registerPublication(context, request, deps);
    const suspended = await revalidateApplicationCapability(
      route,
      false,
      true,
      '2026-11-27T00:01:00Z',
    );
    expect(suspended.status).toBe('suspended');
    expect(suspended.dataPlaneStatus).toBe('withdrawn');
  });

  it('does not treat Gateway acceptance as application authorization', async () => {
    const { deps } = dependencies('accepted');
    await expect(
      registerPublication(
        {
          ...context,
          principal: { principalId: '', sessionId: 'session-a' },
        },
        request,
        deps,
      ),
    ).rejects.toMatchObject({ code: 'AUTHORIZATION_DENIED' });
  });

  it('withdrawal remains incomplete if control-plane withdrawal cannot complete', async () => {
    const { deps } = dependencies('accepted');
    const route = await registerPublication(context, request, deps);
    (
      deps.gateway.withdraw as unknown as {
        mockResolvedValueOnce: (value: unknown) => unknown;
      }
    ).mockResolvedValueOnce({ outcome: 'unavailable' });
    const withdrawn = await withdrawPublication(context, route.id, deps);
    expect(withdrawn.status).toBe('incomplete');
    expect(withdrawn.controlPlaneStatus).toBe('unavailable');
  });

  it('disable and suspend remove externally active routing', async () => {
    const { deps } = dependencies('accepted');
    const route = await registerPublication(context, request, deps);
    const disabled = await disablePublication(context, route.id, deps);
    expect(disabled.status).toBe('disabled');
    expect(disabled.dataPlaneStatus).toBe('withdrawn');
  });
});
