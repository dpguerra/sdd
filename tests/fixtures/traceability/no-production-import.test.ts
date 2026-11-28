import { expect, it } from 'vitest';

it('provides a test-local fixture without production imports', () => {
  expect(2 + 2).toBe(4);
});
