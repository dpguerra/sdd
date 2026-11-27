import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { refreshModuleTemplate } from '../../../src/contexts/module-catalog/application/refresh-module-template';
import { moduleTemplate } from '../../../src/contexts/module-catalog/application/module-template';

async function sourceFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const result: string[] = [];
  for (const entry of entries) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) result.push(...(await sourceFiles(path)));
    else if (entry.name.endsWith('.ts')) result.push(path);
  }
  return result;
}

describe('generated scaffold boundaries', () => {
  it('contains no framework or provider imports in the generated template', async () => {
    const files = await sourceFiles(
      resolve('src/contexts/module-catalog/infrastructure/templates'),
    );
    for (const file of files) {
      const text = await readFile(file, 'utf8');
      expect(text).not.toMatch(/@prisma\/|@nestjs\/|amqplib|kafkajs/i);
    }
  });

  it('does not use a hard-coded module allowlist', async () => {
    const files = await sourceFiles(resolve('src/contexts/module-catalog'));
    for (const file of files) {
      const text = await readFile(file, 'utf8');
      expect(text).not.toMatch(/allowedModules|moduleAllowlist/i);
    }
  });

  it('rejects incompatible major and breaking standards changes', () => {
    const current = {
      version: '1.0.0',
      releaseDate: '2026-11-27',
      breakingChanges: [],
      migrationGuide: 'urn:migration:1',
    };
    expect(
      refreshModuleTemplate(current, { ...current, version: '2.0.0' }, [])
        .outcome,
    ).toBe('lifecycle_gate');
    expect(
      refreshModuleTemplate(
        current,
        { ...current, breakingChanges: ['domain contract'] },
        [],
      ).outcome,
    ).toBe('core_change_required');
  });

  it('provides owner-controlled persistence and projection responsibilities', () => {
    const files = moduleTemplate({
      moduleId: 'billing',
      moduleName: 'Billing',
      standardsVersion: '1.0.0',
      manifestReference: 'urn:module:billing:1.0.0',
    });
    expect(files.map((file) => file.relativePath)).toEqual(
      expect.arrayContaining([
        'src/contexts/billing/application/ports/persistence.ts',
        'src/contexts/billing/migrations/001-init.sql',
        'src/contexts/billing/application/projections/README.md',
      ]),
    );
  });
});
