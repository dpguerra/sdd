import { describe, expect, it } from 'vitest';
import {
  applyConfigurationUpdate,
  resolveConfigurationEnvironment,
  ActiveConfigurationState,
} from '../../../src/contexts/configuration/application/apply-configuration';
import { ConfigurationValue } from '../../../src/contexts/configuration/domain/configuration-records';

const candidate = (
  source: ConfigurationValue['source'],
  scopeType: ConfigurationValue['scopeType'],
  value: unknown,
  tenantId: string | null = null,
  moduleId: string | null = null,
): ConfigurationValue => ({
  id: `${source}-${scopeType}-${String(value)}`,
  key: 'feature.analytics',
  source,
  scopeType,
  tenantId,
  moduleId,
  environment: 'production',
  version: 1,
  value,
  secretReference: null,
  secret: false,
  validFrom: '2026-11-27T00:00:00Z',
  updatedAt: '2026-11-27T00:00:00Z',
});

describe('environment-specific configuration resolution', () => {
  it('applies environment and source/scope precedence', () => {
    expect(
      resolveConfigurationEnvironment(
        'production',
        [
          candidate('database', 'tenant', false, 'tenant-a'),
          candidate('file', 'tenant', true, 'tenant-a'),
        ],
        'feature.analytics',
        'tenant',
        'tenant-a',
        null,
      )?.value,
    ).toBe(true);
  });

  it('preserves the last valid value after an invalid update', () => {
    const state: ActiveConfigurationState = {
      activeValue: 'postgres://old.example/db',
      stagedValue: null,
      stagedDatabaseUrl: false,
      version: 1,
      featureFlags: {},
    };
    expect(() =>
      applyConfigurationUpdate({
        state,
        key: 'database.url',
        value: 'not-a-database-url',
        secretReference: null,
        activation: 'restart',
        validFrom: '2026-11-27T00:01:00Z',
        version: 2,
      }),
    ).toThrow();
    expect(state.activeValue).toBe('postgres://old.example/db');
  });

  it('applies runtime feature flags immediately', () => {
    const state: ActiveConfigurationState = {
      activeValue: null,
      stagedValue: null,
      stagedDatabaseUrl: false,
      version: 1,
      featureFlags: { 'feature.analytics': false },
    };
    expect(
      applyConfigurationUpdate({
        state,
        key: 'feature.analytics',
        value: true,
        secretReference: null,
        activation: 'runtime',
        validFrom: '2026-11-27T00:01:00Z',
        version: 2,
      }).featureFlags['feature.analytics'],
    ).toBe(true);
  });
});
