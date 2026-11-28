import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { load } from 'js-yaml';
import { describe, expect, it } from 'vitest';
import { moduleTemplate } from '../../../src/contexts/module-catalog/infrastructure/templates/module-template';
import { validateManifest } from '../../../src/contexts/module-catalog/application/manifest-validation';

describe('generated module contract declarations', () => {
  it('pre-populates referenced Integration Event and synchronous declarations', () => {
    const files = moduleTemplate({
      moduleId: 'orders',
      moduleName: 'Orders',
      standardsVersion: '1.0.0',
      manifestReference: 'urn:module:orders:1.0.0',
    });
    const content = files.map((file) => file.content).join('\n');
    expect(content).not.toContain('@fastify/');
    expect(content).toContain('integration-event-placeholder.json');
    expect(content).toContain('synchronous-contract-placeholder.json');
    expect(content).toContain('orders-placeholder');
  });

  it('validates the synchronous placeholder against module API declarations', () => {
    const schema = JSON.parse(
      readFileSync(
        'specs/001-platform-core-foundation/contracts/module-api-declarations.schema.json',
        'utf8',
      ),
    ) as object;
    const declaration = moduleTemplate({
      moduleId: 'orders',
      moduleName: 'Orders',
      standardsVersion: '1.0.0',
      manifestReference: 'urn:module:orders:1.0.0',
    }).find((file) =>
      file.relativePath.endsWith('synchronous-contract-placeholder.json'),
    );
    const ajv = new Ajv2020({ allErrors: true });
    addFormats(ajv);
    expect(ajv.validateSchema(schema)).toBe(true);
    expect(ajv.validate(schema, JSON.parse(declaration?.content ?? '{}'))).toBe(
      true,
    );
  });

  it('uses a machine-readable placeholder envelope matching the Integration Event contract', () => {
    const declaration = moduleTemplate({
      moduleId: 'orders',
      moduleName: 'Orders',
      standardsVersion: '1.0.0',
      manifestReference: 'urn:module:orders:1.0.0',
    }).find((file) =>
      file.relativePath.endsWith('integration-event-placeholder.json'),
    );
    const event = JSON.parse(declaration?.content ?? '{}') as Record<
      string,
      unknown
    >;
    expect(event).toMatchObject({
      tenant_id: 'tenant-placeholder',
      schema_version: '1.0.0',
      source_module: 'orders',
      metadata: { correlation_id: 'correlation-placeholder' },
    });
    expect(event.event_type).toBe('orders.PlaceholderChanged');
    expect(event.event_id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });

  it('validates the generated Integration Event placeholder against the existing YAML schema', () => {
    const document = load(
      readFileSync(
        'specs/001-platform-core-foundation/contracts/integration-events-v1.yaml',
        'utf8',
      ),
    );
    if (
      typeof document !== 'object' ||
      document === null ||
      Array.isArray(document)
    ) {
      throw new TypeError(
        'Integration Event YAML must contain an object schema.',
      );
    }
    const declaration = moduleTemplate({
      moduleId: 'orders',
      moduleName: 'Orders',
      standardsVersion: '1.0.0',
      manifestReference: 'urn:module:orders:1.0.0',
    }).find((file) =>
      file.relativePath.endsWith('integration-event-placeholder.json'),
    );
    const ajv = new Ajv2020({ allErrors: true, strictTypes: false });
    addFormats(ajv);
    expect(ajv.validateSchema(document)).toBe(true);
    expect(
      ajv.validate(document, JSON.parse(declaration?.content ?? '{}')),
    ).toBe(true);
  });

  it('allows optional synchronous capability declarations without forcing them', () => {
    const manifest = moduleTemplate({
      moduleId: 'orders',
      moduleName: 'Orders',
      standardsVersion: '1.0.0',
      manifestReference: 'urn:module:orders:1.0.0',
    }).find((file) => file.relativePath.endsWith('manifest.json'));
    expect(manifest?.content).toContain('"capabilities": []');
  });

  it('FR-149 accepts logical Notification capability without provider details', () => {
    expect(validateManifest({
      id: 'notifications',
      name: 'Notifications',
      standardsVersion: '1.0.0',
      manifestReference: 'urn:module:notifications:1.0.0',
      capabilities: ['notification-intent'],
      notification: { capability: 'notification-intent' },
    }).capabilities).toEqual(['notification-intent']);
  });

  it('FR-149 rejects provider names and plaintext credentials', () => {
    expect(() => validateManifest({
      id: 'notifications',
      name: 'Notifications',
      standardsVersion: '1.0.0',
      manifestReference: 'urn:module:notifications:1.0.0',
      providerName: 'SendGrid',
    })).toThrow(/provider field is prohibited|provider-specific/i);

    expect(() => validateManifest({
      id: 'notifications',
      name: 'Notifications',
      standardsVersion: '1.0.0',
      manifestReference: 'urn:module:notifications:1.0.0',
      providerCredential: 'PLAINTEXT-SECRET-7f3a',
    })).toThrow(/provider credentials|provider field|PLAINTEXT-SECRET-7f3a/i);
  });
});
