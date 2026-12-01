import { describe, expect, it } from 'vitest';
import {
  ExposureGateEvidence, CanonicalApiDeclaration, PublishableOperation,
  validateCanonicalDeclaration, validateRoutePublicationMetadata,
} from '../../../src/contexts/api-publication/application/validate-api-declaration';

const declaration: CanonicalApiDeclaration = {
  id: 'api-a', moduleId: 'module-a', contractName: 'User API', contractVersion: '1.0.0',
  machineReadableContract: '{}', compatibilityRule: 'backward-compatible',
  requestSemantics: 'request', responseSemantics: 'response', businessErrorSemantics: 'errors',
  authenticationRequirement: true, authorizationRequirement: true, tenantRequirement: 'tenant', observabilityRequirement: true,
};
const operation: PublishableOperation = {
  id: 'operation-a', canonicalApiDeclarationId: 'api-a', operationName: 'getUser',
  availabilityScope: 'tenant-scoped', compatibilityRule: 'compatible', authenticationRequirement: true,
  authorizationRequirement: true, tenantRequirement: 'tenant', observabilityRequirement: true,
};
const allGates: ExposureGateEvidence = { contract: true, architecture: true, security: true, authorization: true, tenant: true, channel: true };
const metadata = {
  contractVersion: '1.0.0', publicationIntent: 'tenant-scoped' as const, edgeAuthenticationRequired: true,
  trafficPolicy: 'standard', requestSizeLimitBytes: 1024, abusiveTrafficProtection: 'rate-limited',
  corsPolicy: 'same-origin', observability: { correlation: true, trace: true }, compatibilityMetadata: ['v1'],
};

describe('API declaration publication validation', () => {
  it('rejects incomplete route metadata', () => {
    expect(() => validateRoutePublicationMetadata({ ...metadata, trafficPolicy: ' ' })).toThrow('Route publication metadata is incomplete.');
    expect(() => validateRoutePublicationMetadata({ ...metadata, requestSizeLimitBytes: 0 })).toThrow('Route publication metadata is incomplete.');
    expect(() => validateRoutePublicationMetadata(metadata)).not.toThrow();
  });

  it('rejects provider secrets and missing declaration fields', () => {
    expect(() => validateCanonicalDeclaration({ ...declaration, machineReadableContract: 'providerCredential' }, [operation], allGates))
      .toThrow('Notification business contract provider credentials or provider-specific fields are prohibited.');
    expect(() => validateCanonicalDeclaration({ ...declaration, id: ' ' }, [operation], allGates))
      .toThrow('Canonical API declaration id is required.');
    expect(() => validateCanonicalDeclaration({ ...declaration, compatibilityRule: ' ' }, [operation], allGates))
      .toThrow('Canonical API compatibility rule is required.');
  });

  it('requires compatible operation links and reports failed exposure gates', () => {
    expect(() => validateCanonicalDeclaration(declaration, [], allGates))
      .toThrow('Canonical API declaration has no valid publishable operation.');
    expect(() => validateCanonicalDeclaration(declaration, [{ ...operation, compatibilityRule: ' ' }], allGates))
      .toThrow('Publishable operation is not linked to a valid declaration.');
    expect(validateCanonicalDeclaration(declaration, [operation], { ...allGates, security: false })).toEqual(['security']);
    expect(validateCanonicalDeclaration(declaration, [operation], allGates)).toEqual([]);
  });
});
