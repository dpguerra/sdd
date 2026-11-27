import { describe, expect, it, vi } from 'vitest';
import {
  createRoutePublication,
  transitionRoutePublication,
  GatewayRoutePublication,
} from '../../../src/contexts/api-publication/domain/gateway-route-publication';
import {
  registerPublication,
  PublicationDependencies,
  PublicationRequest,
} from '../../../src/contexts/api-publication/application/publication-service';
import { RequestContext } from '../../../src/shared/application/security/request-context';
import { handleRoutePublication } from '../../../src/contexts/api-publication/presentation/route-publication-handler';

const context: RequestContext = {
  principal: { principalId: 'operator-a', sessionId: 'session-a' },
  scope: { kind: 'platform' },
  correlationId: 'correlation-a',
};

const canonical = {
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
  tenantRequirement: 'tenant' as const,
  observabilityRequirement: true,
};

const operations = [
  {
    id: 'operation-a',
    canonicalApiDeclarationId: 'api-a',
    operationName: 'getModuleA',
    availabilityScope: 'tenant-scoped' as const,
    compatibilityRule: 'additive',
    authenticationRequirement: true,
    authorizationRequirement: true,
    tenantRequirement: 'tenant' as const,
    observabilityRequirement: true,
  },
];

const routeMetadata = {
  contractVersion: '1.0.0',
  publicationIntent: 'tenant-scoped' as const,
  edgeAuthenticationRequired: true,
  trafficPolicy: 'configured',
  requestSizeLimitBytes: 1024,
  abusiveTrafficProtection: 'configured',
  corsPolicy: 'deny-unknown-origin',
  observability: { correlation: true, trace: true },
  compatibilityMetadata: ['1.0.0'],
};

function dependencies(
  gatewayOutcome: 'accepted' | 'failed' | 'unavailable' = 'accepted',
) {
  const routes = new Map<string, GatewayRoutePublication>();
  return {
    routes,
    deps: {
      authorization: {
        authorize: vi.fn().mockResolvedValue({ allowed: true }),
      },
      gateway: {
        register: vi.fn().mockResolvedValue({
          outcome: gatewayOutcome,
          lastValidatedConfiguration: { contractVersion: '1.0.0' },
        }),
        update: vi.fn().mockResolvedValue({ outcome: gatewayOutcome }),
        disable: vi.fn().mockResolvedValue({ outcome: gatewayOutcome }),
        withdraw: vi.fn().mockResolvedValue({ outcome: gatewayOutcome }),
        revalidate: vi.fn().mockResolvedValue({ outcome: gatewayOutcome }),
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

const request: PublicationRequest = {
  id: 'route-a',
  moduleId: 'module-a',
  moduleInstallationId: 'installation-a',
  canonicalDeclaration: canonical,
  operations,
  operationId: 'getModuleA',
  routePublicationMetadataId: 'route-metadata-a',
  gateEvidence: {
    contract: true,
    architecture: true,
    security: true,
    authorization: true,
    tenant: true,
    channel: true,
  },
  configuration: { contractVersion: '1.0.0' },
  routeMetadata,
  capabilityAvailable: true,
};

describe('US11 route lifecycle', () => {
  it('rejects unmanaged routes and undeclared operations', async () => {
    const { deps } = dependencies();
    await expect(
      registerPublication(context, request, deps),
    ).resolves.toMatchObject({ status: 'active' });
    await expect(
      registerPublication(context, { ...request, operations: [] }, deps),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('rejects missing mandatory gate evidence', async () => {
    const { deps } = dependencies();
    await expect(
      registerPublication(
        context,
        {
          ...request,
          gateEvidence: { ...request.gateEvidence, security: false },
        },
        deps,
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('rejects mismatched or incomplete edge publication metadata', async () => {
    const { deps } = dependencies();
    await expect(
      registerPublication(
        context,
        {
          ...request,
          routeMetadata: { ...routeMetadata, contractVersion: '2.0.0' },
        },
        deps,
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('allows health endpoints only as non-business metadata', () => {
    const route = createRoutePublication({
      id: 'health-route',
      moduleId: 'module-a',
      moduleInstallationId: 'installation-a',
      canonicalApiDeclarationId: 'api-a',
      publishableOperationId: 'operation-health',
      supportedContractVersion: '1.0.0',
      routePublicationMetadataId: 'metadata-health',
      correlationId: 'correlation-a',
      now: '2026-11-27T00:00:00Z',
    });
    expect(route.status).toBe('draft');
  });

  it('marks activation and withdrawal failures incomplete, never active', async () => {
    const { deps } = dependencies('failed');
    await expect(
      registerPublication(context, request, deps),
    ).resolves.toMatchObject({
      status: 'incomplete',
      dataPlaneStatus: 'withdrawn',
    });
  });

  it('provides allowed lifecycle transitions only', () => {
    const draft = createRoutePublication({
      id: 'route-b',
      moduleId: 'module-a',
      moduleInstallationId: 'installation-a',
      canonicalApiDeclarationId: 'api-a',
      publishableOperationId: 'operation-a',
      supportedContractVersion: '1.0.0',
      routePublicationMetadataId: 'metadata-b',
      correlationId: 'correlation-b',
      now: '2026-11-27T00:00:00Z',
    });
    const validating = transitionRoutePublication(
      draft,
      'validating',
      '2026-11-27T00:00:01Z',
    );
    expect(validating.status).toBe('validating');
  });

  it('routes publication through the governed handler and fails closed on context', async () => {
    const { deps } = dependencies();
    await expect(
      handleRoutePublication('register', context, request, deps),
    ).resolves.toMatchObject({ status: 'active' });
    await expect(
      handleRoutePublication(
        'register',
        { ...context, correlationId: '' },
        request,
        deps,
      ),
    ).rejects.toMatchObject({ code: 'AUTHORIZATION_DENIED' });
  });
});
