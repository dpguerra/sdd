import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ValidationError } from '../../../shared/application/errors/error-hierarchy';
import { validateManifest } from './manifest-validation';

export interface ScaffoldValidationResult {
  readonly valid: true;
  readonly files: readonly string[];
}

async function fileList(
  root: string,
  current = root,
): Promise<readonly string[]> {
  const entries = await readdir(current, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const path = resolve(current, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await fileList(root, path)));
    } else {
      files.push(path.slice(root.length + 1).replace(/\\/g, '/'));
    }
  }
  return Object.freeze(files.sort());
}

export async function validateScaffold(
  workspace: string,
  moduleId: string,
): Promise<ScaffoldValidationResult> {
  if (!/^[a-z][a-z0-9-]*$/.test(moduleId)) {
    throw new ValidationError('Module id must be lowercase kebab-case.');
  }
  const root = resolve(workspace);
  const files = await fileList(root);
  const base = `src/contexts/${moduleId}`;
  const required = [
    `${base}/domain/module.ts`,
    `${base}/application/module-service.ts`,
    `${base}/presentation/module-handler.ts`,
    `${base}/infrastructure/module-adapter.ts`,
    `${base}/application/ports/module-outbound.ts`,
    `${base}/manifest.json`,
    `${base}/contracts/README.md`,
    `${base}/contracts/integration-event-placeholder.json`,
    `${base}/contracts/synchronous-contract-placeholder.json`,
    `${base}/governance/module.yaml`,
    `${base}/tests/module.test.ts`,
    `${base}/application/ports/persistence.ts`,
    `${base}/migrations/001-init.sql`,
    `${base}/application/projections/README.md`,
  ];
  if (required.some((path) => !files.includes(path))) {
    throw new ValidationError('Scaffold inventory is incomplete.');
  }
  const manifestText = await readFile(
    resolve(root, `${base}/manifest.json`),
    'utf8',
  );
  validateManifest(JSON.parse(manifestText) as unknown);
  for (const file of files) {
    if (!file.endsWith('.ts')) continue;
    const text = await readFile(resolve(root, file), 'utf8');
    if (
      /@nestjs\/|@prisma\/|fastify(?:\/|$)|pg(?:\/|$)|redis(?:\/|$)|amqplib|kafkajs/i.test(
        text,
      )
    ) {
      throw new ValidationError(
        'Generated scaffold contains prohibited framework or provider imports.',
      );
    }
    if (
      file.includes('/domain/') &&
      /(?:application|infrastructure|presentation)\//.test(text)
    ) {
      throw new ValidationError(
        'Generated scaffold violates domain boundaries.',
      );
    }
  }
  return Object.freeze({ valid: true, files });
}
