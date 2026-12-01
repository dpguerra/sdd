import { describe, expect, it } from 'vitest';
import {
  createRoutePublication, RoutePublicationError, transitionRoutePublication,
} from '../../../src/contexts/api-publication/domain/gateway-route-publication';

const input = {
  id: 'route-a', moduleId: 'module-a', moduleInstallationId: 'install-a',
  canonicalApiDeclarationId: 'api-a', publishableOperationId: 'operation-a',
  supportedContractVersion: '1.0.0', routePublicationMetadataId: 'metadata-a',
  correlationId: 'corr-a', now: '2026-11-30T00:00:00Z',
};

describe('gateway route publication domain', () => {
  it('rejects missing identity and invalid timestamps', () => {
    expect(new RoutePublicationError('bad').code).toBe('ROUTE_PUBLICATION_VIOLATION');
    expect(() => createRoutePublication({ ...input, moduleId: ' ' })).toThrow('moduleId is required.');
    expect(() => createRoutePublication({ ...input, now: 'bad' })).toThrow('Valid timestamps are required.');
  });

  it('rejects invalid transition time and state transitions', () => {
    const route = createRoutePublication(input);
    expect(() => transitionRoutePublication(route, 'active', '2026-11-30T01:00:00Z'))
      .toThrow('Route transition draft -> active is not allowed.');
    expect(() => transitionRoutePublication(route, 'validating', 'bad'))
      .toThrow('Valid timestamps are required.');
  });

  it('applies a permitted transition and preserves supplied route evidence', () => {
    const route = createRoutePublication(input);
    const changed = transitionRoutePublication(route, 'validating', '2026-11-30T01:00:00Z', {
      validationEvidence: ['check-a'], lastValidatedConfiguration: { version: 1 },
      lastValidatedAt: '2026-11-30T00:59:00Z', dataPlaneStatus: 'active',
      controlPlaneStatus: 'unavailable', discrepancyReason: 'lagging',
    });
    expect(changed).toMatchObject({ status: 'validating', validationEvidence: ['check-a'], dataPlaneStatus: 'active', controlPlaneStatus: 'unavailable', discrepancyReason: 'lagging' });
    expect(Object.isFrozen(changed.validationEvidence)).toBe(true);
    const unchangedEvidence = transitionRoutePublication(route, 'rejected', '2026-11-30T02:00:00Z');
    expect(unchangedEvidence.validationEvidence).toBe(route.validationEvidence);
    expect(unchangedEvidence.discrepancyReason).toBeNull();
  });
});
