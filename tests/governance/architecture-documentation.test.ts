import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('T142 architecture documentation', () => {
  it('produces real architecture documentation with required boundaries', () => {
    const content = readFileSync(
      'docs/architecture/platform-boundaries.md',
      'utf8',
    );
    expect(content).toContain('Bounded contexts');
    expect(content).toContain('Deferred decisions');
    expect(content).toContain('G-GATEWAY-001');
  });

  it('does not present deferred decisions as completed', () => {
    const content = readFileSync(
      'docs/architecture/platform-boundaries.md',
      'utf8',
    );
    expect(content).not.toContain('G-GATEWAY-001: DECIDED');
  });
});
