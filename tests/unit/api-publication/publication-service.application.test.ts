import { describe, expect, it } from 'vitest';
import {
  disablePublication, PublicationDependencies, PublicationRequest, registerPublication,
  revalidateApplicationCapability, updatePublication, withdrawPublication,
} from '../../../src/contexts/api-publication/application/publication-service';
import { createRoutePublication, transitionRoutePublication } from '../../../src/contexts/api-publication/domain/gateway-route-publication';
import { GatewayControlResponse } from '../../../src/contexts/api-publication/application/ports/gateway-management';
import { RequestContext } from '../../../src/shared/application/security/request-context';

const context: RequestContext = { principal: { principalId: 'operator-a', sessionId: 'session-a' }, scope: { kind: 'platform' }, correlationId: 'corr-a' };
const declaration = { id: 'api-a', moduleId: 'module-a', contractName: 'User API', contractVersion: '1.0.0', machineReadableContract: '{}', compatibilityRule: 'backward-compatible', requestSemantics: 'request', responseSemantics: 'response', businessErrorSemantics: 'errors', authenticationRequirement: true, authorizationRequirement: true, tenantRequirement: 'tenant' as const, observabilityRequirement: true };
const operation = { id: 'operation-a', canonicalApiDeclarationId: 'api-a', operationName: 'getUser', availabilityScope: 'tenant-scoped' as const, compatibilityRule: 'compatible', authenticationRequirement: true, authorizationRequirement: true, tenantRequirement: 'tenant' as const, observabilityRequirement: true };
const request: PublicationRequest = {
  id: 'route-a', moduleId: 'module-a', moduleInstallationId: 'install-a', canonicalDeclaration: declaration,
  operations: [operation], operationId: 'getUser', routePublicationMetadataId: 'metadata-a',
  gateEvidence: { contract: true, architecture: true, security: true, authorization: true, tenant: true, channel: true },
  configuration: { revision: 1 },
  routeMetadata: { contractVersion: '1.0.0', publicationIntent: 'tenant-scoped', edgeAuthenticationRequired: true, trafficPolicy: 'standard', requestSizeLimitBytes: 1024, abusiveTrafficProtection: 'rate-limited', corsPolicy: 'same-origin', observability: { correlation: true, trace: true }, compatibilityMetadata: ['v1'] },
  capabilityAvailable: true,
};
const accepted: GatewayControlResponse = { outcome: 'accepted', lastValidatedConfiguration: { revision: 2 } };

function activeRoute() {
  const route = createRoutePublication({ id: 'route-a', moduleId: 'module-a', moduleInstallationId: 'install-a', canonicalApiDeclarationId: 'api-a', publishableOperationId: 'operation-a', supportedContractVersion: '1.0.0', routePublicationMetadataId: 'metadata-a', correlationId: 'corr-a', now: '2026-11-30T00:00:00Z' });
  const validating = transitionRoutePublication(route, 'validating', '2026-11-30T00:00:00Z');
  const activating = transitionRoutePublication(validating, 'activating', '2026-11-30T00:00:00Z');
  return transitionRoutePublication(activating, 'active', '2026-11-30T00:00:00Z');
}
function dependencies(response: GatewayControlResponse = accepted, existing = activeRoute()): PublicationDependencies & { saved: unknown[] } {
  const saved: unknown[] = [];
  return {
    authorization: { authorize: async () => ({ allowed: true }) },
    gateway: { register: async () => response, update: async () => response, disable: async () => response, withdraw: async () => response, revalidate: async () => response },
    store: { save: async (route) => { saved.push(route); }, get: async (id) => id === existing.id ? existing : null },
    clock: { now: () => '2026-11-30T01:00:00Z' }, saved,
  };
}

describe('API publication application', () => {
  it('requires platform authorization, capability, metadata, gates, and the requested operation', async () => {
    await expect(registerPublication({ ...context, scope: { kind: 'tenant', tenantId: 'tenant-a' } }, request, dependencies())).rejects.toThrow('API publication requires platform operator authority.');
    await expect(registerPublication({ ...context, principal: { principalId: ' ', sessionId: 'session-a' } }, request, dependencies())).rejects.toThrow('API publication requires valid authorization context.');
    const denied = { ...dependencies(), authorization: { authorize: async () => ({ allowed: false, reason: 'denied' }) } };
    await expect(registerPublication(context, request, denied)).rejects.toThrow('The requested action is not authorized.');
    await expect(registerPublication(context, { ...request, capabilityAvailable: false }, dependencies())).rejects.toThrow('Capability is unavailable.');
    await expect(registerPublication(context, { ...request, routeMetadata: { ...request.routeMetadata, contractVersion: '2.0.0' } }, dependencies())).rejects.toThrow('Route publication contract version does not match the declaration.');
    await expect(registerPublication(context, { ...request, gateEvidence: { ...request.gateEvidence, security: false } }, dependencies())).rejects.toThrow('Publication gates failed: security');
    await expect(registerPublication(context, { ...request, operations: [] }, dependencies())).rejects.toThrow('Canonical API declaration has no valid publishable operation.');
    await expect(registerPublication(context, { ...request, operationId: 'missing' }, dependencies())).rejects.toThrow('Publishable operation is missing.');
  });

  it.each([
    [{ outcome: 'unavailable', discrepancyReason: 'offline' } as const, 'incomplete', 'unavailable'],
    [{ outcome: 'failed', discrepancyReason: 'rejected' } as const, 'incomplete', 'available'],
    [accepted, 'active', 'available'],
  ])('records register gateway outcome %s and persists the route', async (response, status, controlPlaneStatus) => {
    const deps = dependencies(response);
    const route = await registerPublication(context, request, deps);
    expect(route).toMatchObject({ status, controlPlaneStatus });
    expect(deps.saved).toHaveLength(1);
    expect(deps.saved[0]).toBe(route);
  });

  it('withdraws routes across unavailable, failed, and accepted gateway outcomes', async () => {
    for (const [response, status] of [
      [{ outcome: 'unavailable' }, 'incomplete'],
      [{ outcome: 'failed' }, 'incomplete'],
      [accepted, 'withdrawn'],
    ] as const) {
      const deps = dependencies(response);
      const result = await withdrawPublication(context, 'route-a', deps);
      expect(result.status).toBe(status);
      expect(deps.saved).toHaveLength(1);
    }
    await expect(withdrawPublication(context, 'missing', dependencies())).rejects.toThrow('Route publication was not found.');
  });

  it('updates route state for gateway outcomes and rejects missing routes', async () => {
    for (const [response, status] of [
      [{ outcome: 'unavailable' }, 'incomplete'],
      [{ outcome: 'failed' }, 'incomplete'],
      [accepted, 'active'],
    ] as const) {
      expect((await updatePublication(context, 'route-a', { revision: 3 }, dependencies(response))).status).toBe(status);
    }
    await expect(updatePublication(context, 'missing', {}, dependencies(accepted, { ...activeRoute(), id: 'another' }))).rejects.toThrow('Route publication was not found.');
  });

  it('disables route state across gateway outcomes and rejects missing routes', async () => {
    for (const [response, status] of [
      [{ outcome: 'unavailable' }, 'incomplete'],
      [{ outcome: 'failed' }, 'incomplete'],
      [accepted, 'disabled'],
    ] as const) {
      expect((await disablePublication(context, 'route-a', dependencies(response))).status).toBe(status);
    }
    await expect(disablePublication(context, 'missing', dependencies(accepted, { ...activeRoute(), id: 'another' }))).rejects.toThrow('Route publication was not found.');
  });

  it('suspends on missing capability or authorization and otherwise preserves the route', async () => {
    const route = activeRoute();
    expect(await revalidateApplicationCapability(route, true, true, '2026-11-30T01:00:00Z')).toBe(route);
    expect(await revalidateApplicationCapability(route, false, true, '2026-11-30T01:00:00Z')).toMatchObject({ status: 'suspended', dataPlaneStatus: 'withdrawn' });
    expect(await revalidateApplicationCapability(route, true, false, '2026-11-30T01:00:00Z')).toMatchObject({ status: 'suspended' });
  });
});
