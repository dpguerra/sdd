import { describe, expect, it } from 'vitest';
import {
  applyConfigurationUpdate,
  resolveConfigurationEnvironment,
} from '../../../src/contexts/configuration/application/apply-configuration';
import { ConfigurationValue } from '../../../src/contexts/configuration/domain/configuration-records';

const state = {
  activeValue: 'old',
  stagedValue: null,
  stagedDatabaseUrl: false,
  version: 4,
  featureFlags: {},
};

describe('configuration application boundary cases', () => {
  it('rejects an absent environment and candidate mismatches without selecting a winner', () => {
    expect(() =>
      resolveConfigurationEnvironment('   ', [], 'feature.a', 'global', null, null),
    ).toThrow();

    const candidate: ConfigurationValue = {
      id: 'candidate',
      key: 'feature.a',
      source: 'database',
      scopeType: 'tenant',
      tenantId: 'tenant-a',
      moduleId: null,
      environment: 'production',
      version: 1,
      value: true,
      secretReference: null,
      secret: false,
      validFrom: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    expect(
      resolveConfigurationEnvironment(
        'production',
        [candidate],
        'feature.a',
        'tenant',
        'tenant-b',
        null,
      ),
    ).toBeNull();
  });

  it('requires a valid secret reference and stages restart activation', () => {
    expect(() =>
      applyConfigurationUpdate({
        state,
        key: 'api.password',
        value: 'plaintext',
        secretReference: null,
        activation: 'runtime',
        validFrom: '2026-12-01T00:00:00.000Z',
        version: 5,
      }),
    ).toThrow(/secret reference/i);

    expect(
      applyConfigurationUpdate({
        state,
        key: 'database.url',
        value: 'postgresql://db.example/platform',
        secretReference: null,
        activation: 'restart',
        validFrom: '2026-12-01T00:00:00.000Z',
        version: 5,
      }),
    ).toMatchObject({
      activeValue: 'old',
      stagedValue: 'postgresql://db.example/platform',
      stagedDatabaseUrl: true,
      version: 5,
    });
  });

  it('rejects stale versions and invalid timestamps before activation', () => {
    expect(() =>
      applyConfigurationUpdate({
        state,
        key: 'feature.a',
        value: true,
        secretReference: null,
        activation: 'runtime',
        validFrom: 'invalid',
        version: 5,
      }),
    ).toThrow(/validFrom/i);
    expect(() =>
      applyConfigurationUpdate({
        state,
        key: 'feature.a',
        value: true,
        secretReference: null,
        activation: 'runtime',
        validFrom: '2026-12-01T00:00:00.000Z',
        version: 4,
      }),
    ).toThrow(/version mismatch/i);
  });
});
