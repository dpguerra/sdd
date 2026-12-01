import { describe, expect, it } from 'vitest';
import { contractsCompatible, defineEventContract } from '../../../src/contexts/event-bus/domain/event-contract';

describe('event contract domain', () => {
  it('rejects invalid event identity and incomplete ordering configuration', () => {
    expect(() => defineEventContract('bad', '1.0.0', 'module-a')).toThrow('Event contract identity is invalid.');
    expect(() => defineEventContract('tenant.UserCreated', 'v1', 'module-a')).toThrow('Event contract identity is invalid.');
    expect(() => defineEventContract('tenant.UserCreated', '1.0.0', 'module-a', { key: ' ', sequenceField: 'seq' })).toThrow('Ordering key and sequence field are required.');
  });

  it('records optional ordering fields and compares type plus schema version', () => {
    const source = defineEventContract('tenant.UserCreated', '1.0.0', 'module-a', { key: 'userId', sequenceField: 'version' });
    const compatible = defineEventContract('tenant.UserCreated', '1.0.0', 'module-b');
    const incompatible = defineEventContract('tenant.UserCreated', '2.0.0', 'module-b');
    expect(source).toMatchObject({ orderingKey: 'userId', sequenceField: 'version' });
    expect(contractsCompatible(source, compatible)).toBe(true);
    expect(contractsCompatible(source, incompatible)).toBe(false);
  });
});
