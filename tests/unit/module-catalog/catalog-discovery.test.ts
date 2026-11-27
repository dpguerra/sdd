import { describe, expect, it } from 'vitest';
import {
  filterMarketplaceCatalog,
  filterModuleCatalog,
} from '../../../src/contexts/module-catalog/application/catalog-queries';
import { ModuleDefinition } from '../../../src/contexts/module-catalog/domain/module-catalog-models';
import {
  extensionInfoCommand,
  extensionListCommand,
} from '../../../packages/cli/src/commands/extension/extension-commands';

describe('US5 catalog discovery', () => {
  const analytics: ModuleDefinition = {
    id: 'analytics',
    description: 'Analytics extension',
    currentVersion: '2.1.0',
    manifestReference: 'urn:module:analytics:manifest:2.1.0',
    createdAt: '2026-11-27T00:00:00Z',
    updatedAt: '2026-11-27T00:00:00Z',
  };

  it('filters catalog entries and returns release details/documentation', () => {
    expect(filterModuleCatalog([analytics], { query: 'analytics' })).toEqual([
      analytics,
    ]);
    expect(
      extensionInfoCommand({
        id: 'analytics',
        currentVersion: '2.1.0',
        description: 'Analytics extension',
        requirements: ['event-contract'],
        documentationReference: 'docs:analytics',
      }).documentationReference,
    ).toBe('docs:analytics');
  });

  it('supports list filtering and exact version filtering', () => {
    expect(
      extensionListCommand(
        [
          {
            id: 'analytics',
            currentVersion: '2.1.0',
            description: 'Analytics extension',
            requirements: [],
            documentationReference: 'docs:analytics',
          },
        ],
        'analytics',
      ),
    ).toHaveLength(1);
    expect(
      filterModuleCatalog([analytics], { currentVersion: '2.0.0' }),
    ).toEqual([]);
  });

  it('T099 computes marketplace filters and installed version/status without cross-module disclosure', () => {
    const views = [
      {
        id: 'analytics',
        description: 'Analytics extension',
        currentVersion: '2.1.0',
        category: 'analytics',
        language: 'typescript',
        compatibility: '1.x',
        status: 'installed' as const,
      },
      {
        id: 'orders',
        description: 'Orders extension',
        currentVersion: '1.0.0',
        category: 'commerce',
        language: 'typescript',
        compatibility: '1.x',
        status: 'published' as const,
      },
    ];
    expect(
      filterMarketplaceCatalog(views, {
        category: 'analytics',
        language: 'typescript',
      }),
    ).toEqual([views[0]]);
  });

  it('T099 rejects conflicting negative marketplace and CLI guidance inputs', () => {
    expect(() =>
      filterMarketplaceCatalog(
        [
          {
            id: 'analytics',
            description: 'Analytics',
            currentVersion: '2.1.0',
            category: 'analytics',
            language: 'typescript',
            compatibility: '1.x',
            status: 'installed',
          },
        ],
        { category: 'PLAINTEXT-SECRET-7f3a' },
      ),
    ).toThrow(/sensitive marker material|VALIDATION_FAILED/i);
  });
});
