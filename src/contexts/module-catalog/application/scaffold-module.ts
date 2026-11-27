import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ValidationError } from '../../../shared/application/errors/error-hierarchy';
import { validateManifest } from './manifest-validation';
import { ModuleTemplateInput, moduleTemplate } from './module-template';

export interface ScaffoldResult {
  readonly root: string;
  readonly files: readonly string[];
}

export async function renderModuleScaffold(
  workspace: string,
  input: ModuleTemplateInput,
): Promise<ScaffoldResult> {
  if (!workspace.trim()) {
    throw new ValidationError('Scaffold workspace is required.');
  }
  validateManifest({
    id: input.moduleId,
    name: input.moduleName,
    standardsVersion: input.standardsVersion,
    manifestReference: input.manifestReference,
  });
  const root = resolve(workspace);
  const files = moduleTemplate(input);
  for (const file of files) {
    const target = resolve(root, file.relativePath);
    if (
      target !== root &&
      !target.startsWith(`${root}${process.platform === 'win32' ? '\\' : '/'}`)
    ) {
      throw new ValidationError('Scaffold path escapes the workspace.');
    }
    await mkdir(resolve(target, '..'), { recursive: true });
    await writeFile(target, file.content, { encoding: 'utf8', flag: 'wx' });
  }
  return Object.freeze({
    root,
    files: Object.freeze(files.map((file) => file.relativePath)),
  });
}
