import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { describe, expect, it } from 'vitest';
import { parseChildProvisioningIntent } from '../../../src/contexts/tenant/application/request-child-provisioning';

const schema: unknown = JSON.parse(
  readFileSync(
    resolve(
      'specs/001-platform-core-foundation/contracts/child-provisioning-request.schema.json',
    ),
    'utf8',
  ),
);
if (typeof schema !== 'object' || schema === null || Array.isArray(schema)) {
  throw new TypeError('Child provisioning schema must be a JSON object.');
}

const ajv = new Ajv2020({ allErrors: true });
ajv.addKeyword('x-application-capability');
addFormats(ajv);
ajv.addSchema(schema);

function validator(definition: string) {
  const validate = ajv.getSchema(
    `urn:platform-core:child-provisioning-request:v1#/$defs/${definition}`,
  );
  if (!validate) {
    throw new TypeError(`Unresolvable schema definition: ${definition}`);
  }
  return validate;
}

const intent = {
  proposedName: 'Child',
  proposedSlug: 'child',
  idempotencyKey: 'request-key',
};

const received = {
  requestId: 'request-1',
  parentTenantId: 'parent-1',
  requesterUserId: 'admin-1',
  ...intent,
  status: 'received',
  creationAuthorized: false,
  submittedAt: '2026-11-27T00:00:00Z',
  correlationId: 'correlation-1',
  traceId: 'trace-1',
  version: 1,
  classification: 'internal',
  auditReference: 'audit-1',
};

const closed = {
  ...received,
  status: 'closed',
  closedAt: '2026-11-27T01:00:00Z',
  closedBy: 'admin-1',
  governingAuthorityReference: 'authority-1',
  version: 2,
};

describe('child provisioning JSON Schema', () => {
  it('validates Draft 2020-12 and resolves every local definition', () => {
    expect(ajv.validateSchema(schema)).toBe(true);
    for (const definition of [
      'requestChildProvisioningInput',
      'requestChildProvisioningResult',
      'childProvisioningRequestRecord',
      'applicationError',
    ]) {
      expect(validator(definition)).toBeTypeOf('function');
    }
  });

  it('accepts intent only and rejects caller-selected authority', () => {
    const validate = validator('requestChildProvisioningInput');
    expect(validate(intent)).toBe(true);
    expect(parseChildProvisioningIntent(intent)).toEqual(intent);
    for (const extra of [
      { parentTenantId: 'another-parent' },
      { requesterUserId: 'another-user' },
      { creationAuthorized: true },
      { tenantId: 'selected-child' },
    ]) {
      expect(validate({ ...intent, ...extra })).toBe(false);
      expect(() =>
        parseChildProvisioningIntent({ ...intent, ...extra }),
      ).toThrow();
    }
  });

  it('accepts a received record but rejects creation authority and terminal fields', () => {
    const validate = validator('childProvisioningRequestRecord');
    expect(validate(received)).toBe(true);
    expect(validate({ ...received, creationAuthorized: true })).toBe(false);
    for (const extra of [
      { closureOutcome: 'withdrawn' },
      { closedAt: '2026-11-27T01:00:00Z' },
      { createdTenantId: 'child-1' },
      { creationEvidenceReference: 'evidence-1' },
    ]) {
      expect(validate({ ...received, ...extra })).toBe(false);
    }
  });

  it('accepts separate not-approved and withdrawn closures without creation evidence', () => {
    const validate = validator('childProvisioningRequestRecord');
    for (const closureOutcome of ['not_approved', 'withdrawn']) {
      const record = { ...closed, closureOutcome };
      expect(validate(record)).toBe(true);
      expect(validate({ ...record, createdTenantId: 'child-1' })).toBe(false);
      expect(validate({ ...record, authorizationDecision: 'denied' })).toBe(
        false,
      );
    }
  });

  it('requires creation evidence fields for a fulfilled closure', () => {
    const validate = validator('childProvisioningRequestRecord');
    const fulfilled = {
      ...closed,
      closureOutcome: 'fulfilled',
      createdTenantId: 'child-1',
      creationOperation: 'createTenant',
      creationAuthority: 'platform_operator',
      creationEvidenceReference: 'creation-audit-1',
    };
    expect(validate(fulfilled)).toBe(true);
    expect(
      validate({ ...fulfilled, creationEvidenceReference: undefined }),
    ).toBe(false);
    expect(validate({ ...fulfilled, creationAuthority: 'tenant_admin' })).toBe(
      false,
    );
  });
});
