import { describe, expect, it } from 'vitest';
import { applyConfigurationUpdate } from '../../../src/contexts/configuration/application/apply-configuration';

describe('configuration lifecycle restart and secret behavior', () => {
  it('keeps a valid staged database URL inactive until restart', () => {
    const before = {
      activeValue: 'postgres://active.example/db',
      stagedValue: null,
      stagedDatabaseUrl: false,
      version: 1,
      featureFlags: {},
    };
    const staged = applyConfigurationUpdate({
      state: before,
      key: 'database.url',
      value: 'postgresql://candidate.example/db',
      secretReference: null,
      activation: 'restart',
      validFrom: '2026-11-27T00:01:00Z',
      version: 2,
    });
    expect(staged.activeValue).toBe('postgres://active.example/db');
    expect(staged.stagedValue).toBe('postgresql://candidate.example/db');
    expect(staged.stagedDatabaseUrl).toBe(true);
  });

  it('never activates an invalid staged database URL', () => {
    const before = {
      activeValue: 'postgres://active.example/db',
      stagedValue: null,
      stagedDatabaseUrl: false,
      version: 1,
      featureFlags: {},
    };
    expect(() =>
      applyConfigurationUpdate({
        state: before,
        key: 'database.url',
        value: 'javascript://unsafe',
        secretReference: null,
        activation: 'restart',
        validFrom: '2026-11-27T00:01:00Z',
        version: 2,
      }),
    ).toThrow();
  });

  it('keeps secret values out of active configuration data', () => {
    const result = applyConfigurationUpdate({
      state: {
        activeValue: null,
        stagedValue: null,
        stagedDatabaseUrl: false,
        version: 1,
        featureFlags: {},
      },
      key: 'smtp.password',
      value: null,
      secretReference: 'secret://smtp/password:v2',
      activation: 'runtime',
      validFrom: '2026-11-27T00:01:00Z',
      version: 2,
    });
    expect(result.activeValue).toBe('secret://smtp/password:v2');
    expect(JSON.stringify(result)).not.toContain('plaintext');
  });
});
