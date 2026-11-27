import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { renderModuleScaffold } from '../../../src/contexts/module-catalog/application/scaffold-module';
import { validateScaffold } from '../../../src/contexts/module-catalog/application/scaffold-validation';
import { validateManifest } from '../../../src/contexts/module-catalog/application/manifest-validation';

const workspaces: string[] = [];

afterEach(async () => {
  await Promise.all(
    workspaces
      .splice(0)
      .map((path) => rm(path, { recursive: true, force: true })),
  );
});

describe('deterministic module scaffold', () => {
  it('creates the complete expected inventory in under five seconds', async () => {
    const workspace = await mkdtemp(join(tmpdir(), 'platform-scaffold-'));
    workspaces.push(workspace);
    await mkdir(join(workspace, 'src'), { recursive: true });
    const started = performance.now();
    const result = await renderModuleScaffold(workspace, {
      moduleId: 'billing',
      moduleName: 'Billing',
      standardsVersion: '1.0.0',
      manifestReference: 'urn:module:billing:1.0.0',
    });
    const elapsed = performance.now() - started;
    expect(elapsed).toBeLessThan(5000);
    expect(result.files).toContain('src/contexts/billing/domain/module.ts');
    expect(result.files).toContain(
      'src/contexts/billing/governance/module.yaml',
    );
    expect(result.files).toContain(
      'src/contexts/billing/contracts/integration-event-placeholder.json',
    );
    expect(result.files).toContain(
      'src/contexts/billing/contracts/synchronous-contract-placeholder.json',
    );
    expect(result.files).toContain(
      'src/contexts/billing/application/ports/persistence.ts',
    );
    expect(result.files).toContain(
      'src/contexts/billing/migrations/001-init.sql',
    );
    expect(result.files).toContain(
      'src/contexts/billing/application/projections/README.md',
    );
    expect(await validateScaffold(workspace, 'billing')).toMatchObject({
      valid: true,
    });
  });

  it('deterministically renders identical file content', async () => {
    const first = await mkdtemp(join(tmpdir(), 'platform-scaffold-a-'));
    const second = await mkdtemp(join(tmpdir(), 'platform-scaffold-b-'));
    workspaces.push(first, second);
    const input = {
      moduleId: 'orders',
      moduleName: 'Orders',
      standardsVersion: '1.0.0',
      manifestReference: 'urn:module:orders:1.0.0',
    };
    await renderModuleScaffold(first, input);
    await renderModuleScaffold(second, input);
    const firstFile = await readFile(
      join(first, 'src/contexts/orders/manifest.json'),
      'utf8',
    );
    const secondFile = await readFile(
      join(second, 'src/contexts/orders/manifest.json'),
      'utf8',
    );
    expect(firstFile).toBe(secondFile);
  });

  it('rejects invalid identity and manifest references', () => {
    expect(() =>
      validateManifest({
        id: 'Bad ID',
        name: 'Bad',
        standardsVersion: '1.0.0',
        manifestReference: '',
      }),
    ).toThrow();
  });
});
