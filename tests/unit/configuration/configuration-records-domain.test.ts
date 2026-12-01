import { describe, expect, it } from 'vitest';
import { ConfigurationRecordError, createConfigurationRecord, ConfigurationValue } from '../../../src/contexts/configuration/domain/configuration-records';

const value: ConfigurationValue = {
  id: 'config-a', key: 'feature.enabled', source: 'environment', scopeType: 'tenant',
  tenantId: 'tenant-a', moduleId: null, environment: 'test', version: 1, value: true,
  secretReference: null, secret: false, validFrom: '2026-11-30T00:00:00Z', updatedAt: '2026-11-30T00:00:00Z',
};

describe('configuration record domain', () => {
  it('rejects incomplete record identity and invalid timestamps', () => {
    expect(new ConfigurationRecordError('bad').code).toBe('CONFIGURATION_RECORD_VIOLATION');
    expect(() => createConfigurationRecord({ ...value, key: ' ' })).toThrow('ConfigurationValue is incomplete.');
    expect(() => createConfigurationRecord({ ...value, validFrom: 'bad' })).toThrow('ConfigurationValue is incomplete.');
  });

  it('requires secret references and excludes material from secret records', () => {
    expect(() => createConfigurationRecord({ ...value, secret: true, secretReference: null, value: null }))
      .toThrow('Secret configuration must use a secret reference.');
    expect(() => createConfigurationRecord({ ...value, secret: true, secretReference: 'vault://secret', value: 'plaintext' }))
      .toThrow('Secret configuration cannot contain secret value material.');
    expect(createConfigurationRecord({ ...value, secret: true, secretReference: 'vault://secret', value: null }).secretReference)
      .toBe('vault://secret');
  });
});
