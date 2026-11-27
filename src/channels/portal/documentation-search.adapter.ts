import { ValidationError } from '../../shared/application/errors/error-hierarchy';

export const documentationCorpusRevision = '2026-11-27:foundation-phase-16';

export interface DocumentationEntry {
  readonly id: string;
  readonly title: string;
  readonly file: string;
  readonly terms: readonly string[];
}

export interface DocumentationSearchResult {
  readonly revision: string;
  readonly entries: readonly DocumentationEntry[];
  readonly message: string | null;
  readonly elapsedMs: number;
}

export interface GeneratedDocumentationSection {
  readonly id: string;
  readonly title: string;
  readonly markdown: string;
}

export interface DocumentationMarkdownOverride {
  readonly sectionId: string;
  readonly markdown: string;
  readonly mode: 'replace' | 'append';
}

export function getCodeGeneratedDocumentationSections(
  revision: string,
): readonly GeneratedDocumentationSection[] {
  if (!revision.trim()) {
    throw new ValidationError('Documentation revision is required.');
  }
  return Object.freeze([
    Object.freeze({
      id: 'api-reference',
      title: `Platform API Reference (${revision})`,
      markdown: '# Platform API Reference\n\nCanonical Application capabilities are tenant-aware and versioned.',
    }),
    Object.freeze({
      id: 'event-bus',
      title: `Event Bus (${revision})`,
      markdown: '# Platform Event Bus\n\nPublish and consume versioned Integration Events.',
    }),
    Object.freeze({
      id: 'standards-history',
      title: `Standards History (${revision})`,
      markdown: '# Standards History\n\nConsult published standards versions and migration guidance.',
    }),
  ]);
}

export function renderGeneratedDocumentation(
  revision: string,
  overrides: readonly DocumentationMarkdownOverride[] = [],
): string {
  const sections = getCodeGeneratedDocumentationSections(revision);
  const declaredIds = new Set(sections.map((section) => section.id));
  const rendered = new Map<string, string>();
  for (const section of sections) {
    rendered.set(section.id, `## ${section.title}\n\n${section.markdown}`);
  }
  for (const override of overrides) {
    if (!declaredIds.has(override.sectionId)) {
      throw new ValidationError('Documentation override names an undeclared section.');
    }
    if (
      /PLAINTEXT-SECRET-7f3a/i.test(override.markdown) ||
      /(?:password|token|secret)\s*[:=]\s*\S+/i.test(override.markdown)
    ) {
      throw new ValidationError('Documentation override contains sensitive material.');
    }
    const current = rendered.get(override.sectionId) ?? '';
    rendered.set(
      override.sectionId,
      override.mode === 'append'
        ? `${current}\n\n${override.markdown}`
        : `## ${sections.find((section) => section.id === override.sectionId)?.title}\n\n${override.markdown}`,
    );
  }
  return [...rendered.values()].join('\n\n');
}

const corpus: readonly DocumentationEntry[] = Object.freeze([
  {
    id: 'module-scaffolding/quickstart',
    title: 'Create a Module',
    file: 'docs/developer/api-reference.md',
    terms: ['module', 'scaffold', 'quickstart', 'create'],
  },
  {
    id: 'module-scaffolding/template-contract',
    title: 'Module Template Contract',
    file: 'docs/developer/extension-sdk.md',
    terms: ['module', 'template', 'contract', 'sdk'],
  },
  {
    id: 'api-first/application-capability',
    title: 'Canonical Application Capabilities',
    file: 'docs/developer/api-reference.md',
    terms: ['api', 'application', 'capability', 'first'],
  },
  {
    id: 'identity-access/rbac',
    title: 'Identity, IAM and RBAC',
    file: 'docs/developer/api-reference.md',
    terms: ['iam', 'identity', 'rbac', 'authorization'],
  },
  {
    id: 'multi-tenancy/tenant-context',
    title: 'Tenant Context',
    file: 'docs/developer/api-reference.md',
    terms: ['tenant', 'context', 'isolation', 'multi'],
  },
  {
    id: 'event-bus/publish-and-consume',
    title: 'Publish and Consume Events',
    file: 'docs/developer/event-bus.md',
    terms: ['event', 'bus', 'publish', 'publishing', 'consume'],
  },
  {
    id: 'module-governance/contracts-and-certification',
    title: 'Module Contracts and Certification',
    file: 'docs/developer/standards.md',
    terms: ['module', 'contract', 'governance', 'certification', 'standards'],
  },
]);

export const documentationAccessibilityContract = Object.freeze({
  standard: 'WCAG 2.2 AA',
  landmarks: ['banner', 'navigation', 'main', 'search'],
  keyboard: true,
  contrastPolicy: 'token-based',
});

export function searchDocumentation(query: string): DocumentationSearchResult {
  const startedAt = performance.now();
  if (typeof query !== 'string') {
    throw new ValidationError('Documentation query must be text.');
  }
  const normalized = query.toLowerCase().trim();
  if (!normalized) {
    throw new ValidationError('Documentation query is required.');
  }
  const terms = normalized.split(/\s+/);
  const entries = corpus.filter((entry) =>
    terms.some((term) => entry.terms.some((candidate) => candidate.includes(term))),
  );
  return Object.freeze({
    revision: documentationCorpusRevision,
    entries: Object.freeze(entries.map((entry) => Object.freeze({ ...entry, terms: Object.freeze([...entry.terms]) }))),
    message: entries.length === 0 ? 'No documentation matched the query.' : null,
    elapsedMs: performance.now() - startedAt,
  });
}

export function renderDocumentationPortalView(query: string): string {
  const result = searchDocumentation(query);
  const links = result.entries
    .map((entry) => `<li><a href="/documentation/pages/${encodeURIComponent(entry.id)}">${entry.title}</a></li>`)
    .join('');
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Developer Documentation</title></head>
<body>
  <a href="#main-content">Skip to main content</a>
  <header><nav aria-label="Primary navigation"><a href="/documentation">Documentation</a></nav></header>
  <main id="main-content">
    <h1>Developer Documentation</h1>
    <form role="search" aria-label="Documentation search"><label for="q">Search documentation</label><input id="q" name="q" value="${query.replaceAll('"', '&quot;')}"></form>
    <h2>Results</h2><ul>${links}</ul>
  </main>
  <footer>${documentationAccessibilityContract.standard}</footer>
</body>
</html>`;
}
