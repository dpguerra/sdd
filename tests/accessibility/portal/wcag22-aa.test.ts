import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  renderDocumentationPortalView,
  documentationAccessibilityContract,
} from '../../../src/channels/portal/documentation-search.adapter';

describe('US8 WCAG 2.2 AA portal contract', () => {
  it('renders a navigable, labeled and skip-link-enabled portal view', () => {
    const view = renderDocumentationPortalView('event publishing');
    expect(view).toContain('lang="en"');
    expect(view).toContain('Skip to main content');
    expect(view).toContain('<nav');
    expect(view).toContain('<main');
    expect(view).toContain('aria-label="Documentation search"');
    expect(view).toContain(documentationAccessibilityContract.standard);
  });

  it('keeps public portal guidance free of private tenant markers', () => {
    const files = [
      'docs/developer/api-reference.md',
      'docs/developer/event-bus.md',
      'docs/developer/extension-sdk.md',
      'docs/developer/standards.md',
    ];
    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      expect(content).not.toContain('tenant-b-private');
    }
  });
});
