import { describe, expect, it } from 'vitest';
import {
  searchDocumentation,
  documentationCorpusRevision,
  renderGeneratedDocumentation,
  getCodeGeneratedDocumentationSections,
} from '../../../src/channels/portal/documentation-search.adapter';

describe('documentation search and page contracts', () => {
  it('returns mapped canonical document identifiers for every portal query', () => {
    const fixtureRevision = 'fixture-revision:phase-16';
    const queries = [
      ['module scaffold quickstart', 'module-scaffolding/quickstart'],
      ['module template contract', 'module-scaffolding/template-contract'],
      ['application capability API first', 'api-first/application-capability'],
      ['IAM RBAC authorization', 'identity-access/rbac'],
      ['tenant context isolation', 'multi-tenancy/tenant-context'],
      ['Event Bus publish consume', 'event-bus/publish-and-consume'],
      ['module contracts certification', 'module-governance/contracts-and-certification'],
    ] as const;

    for (const [query, expected] of queries) {
      const result = searchDocumentation(query);
      expect(result.revision).toBe(documentationCorpusRevision);
      expect(result.entries.map((entry) => entry.id)).toContain(expected);
      expect(JSON.stringify(result)).not.toContain('tenant-b-private');
    }
    expect(fixtureRevision).toContain('phase-16');
  });

  it('returns the documented no-match result instead of a fabricated unknown-topic result', () => {
    const result = searchDocumentation('unknown-topic-fixture-7f3a');
    expect(result.entries).toEqual([]);
    expect(result.message).toBe('No documentation matched the query.');
  });

  it('generates documentation from code and replaces only the declared section', () => {
    const generated = renderGeneratedDocumentation('2.0.0', [
      {
        sectionId: 'api-reference',
        markdown: '# Controlled API override',
        mode: 'replace',
      },
    ]);
    expect(generated).toContain('Platform API Reference (2.0.0)');
    expect(generated).toContain('Controlled API override');
    expect(generated).not.toContain('Canonical Application capabilities are tenant-aware');
    expect(generated).toContain('## Event Bus (2.0.0)');
    expect(generated).toContain('Publish and consume versioned Integration Events.');
  });

  it('rejects undeclared or secret-bearing documentation overrides', () => {
    expect(() =>
      renderGeneratedDocumentation('2.0.0', [
        {
          sectionId: 'undeclared-section',
          markdown: '# Invalid',
          mode: 'replace',
        },
      ]),
    ).toThrow();
    expect(() =>
      renderGeneratedDocumentation('2.0.0', [
        {
          sectionId: 'api-reference',
          markdown: 'PLAINTEXT-SECRET-7f3a',
          mode: 'append',
        },
      ]),
    ).toThrow();
  });

  it('T121/T122 publishes and consults standards history through the portal', () => {
    const sections = getCodeGeneratedDocumentationSections('2.0.0');
    const history = sections.find((section) => section.id === 'standards-history');
    expect(history?.title).toBe('Standards History (2.0.0)');
    expect(history?.markdown).toContain('migration guidance');
    const result = searchDocumentation('standards history migration');
    expect(result.entries.map((entry) => entry.id)).toContain(
      'module-governance/contracts-and-certification',
    );
  });

  it('T121/T122 rejects standards history containing a secret marker', () => {
    expect(() =>
      renderGeneratedDocumentation('2.0.0', [
        {
          sectionId: 'standards-history',
          markdown: 'PLAINTEXT-SECRET-7f3a',
          mode: 'replace',
        },
      ]),
    ).toThrow();
  });
});
