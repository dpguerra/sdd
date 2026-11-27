import { renderModuleScaffold } from '../../../../src/contexts/module-catalog/application/scaffold-module';

export async function moduleScaffoldCommand(
  args: readonly string[],
): Promise<number> {
  const get = (name: string): string | undefined => {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : undefined;
  };
  const moduleId = get('--module-id');
  const moduleName = get('--name');
  const standardsVersion = get('--standards') ?? '1.0.0';
  if (moduleId === undefined || moduleName === undefined) {
    throw new Error('Usage: module:scaffold --module-id <id> --name <name>');
  }
  await renderModuleScaffold(get('--workspace') ?? process.cwd(), {
    moduleId,
    moduleName,
    standardsVersion,
    manifestReference: `urn:module:${moduleId}:1.0.0`,
  });
  return 0;
}
