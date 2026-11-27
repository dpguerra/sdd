import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const sourceRoot = resolve('src');

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory()
      ? sourceFiles(path)
      : entry.name.endsWith('.ts')
        ? [path]
        : [];
  });
}

function portable(path: string): string {
  return path.split(sep).join('/');
}

function violations(file: string, text: string): string[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const fileParts = portable(relative(sourceRoot, file)).split('/');
  const context = fileParts[0] === 'contexts' ? fileParts[1] : undefined;
  const layer = context
    ? fileParts[2]
    : fileParts[0] === 'shared'
      ? fileParts[1]
      : undefined;
  const issues: string[] = [];

  function check(specifier: string): void {
    if (!specifier.startsWith('.')) {
      if (
        layer === 'domain' ||
        (layer === 'application' &&
          /^(?:@nestjs\/|@prisma\/|@opentelemetry\/|fastify(?:\/|$)|pg(?:\/|$)|redis(?:\/|$)|ioredis(?:\/|$)|amqplib(?:\/|$)|kafkajs(?:\/|$))/.test(
            specifier,
          ))
      ) {
        issues.push(`${file}: prohibited ${layer} dependency ${specifier}`);
      }
      return;
    }

    const target = portable(
      relative(sourceRoot, resolve(dirname(file), specifier)),
    ).split('/');
    const targetContext = target[0] === 'contexts' ? target[1] : undefined;
    const targetLayer = targetContext
      ? target[2]
      : target[0] === 'shared'
        ? target[1]
        : undefined;
    if (
      (layer === 'domain' &&
        ['application', 'presentation', 'infrastructure'].includes(
          targetLayer ?? '',
        )) ||
      (layer === 'application' &&
        ['presentation', 'infrastructure'].includes(targetLayer ?? ''))
    ) {
      issues.push(`${file}: outward dependency ${specifier}`);
    }
    if (
      context &&
      targetContext &&
      context !== targetContext &&
      target[2] !== 'contracts'
    ) {
      issues.push(`${file}: cross-context private dependency ${specifier}`);
    }
    if (fileParts[0] === 'shared' && targetContext) {
      issues.push(
        `${file}: shared code imports context-owned code ${specifier}`,
      );
    }
  }

  function visit(node: ts.Node): void {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      check(node.moduleSpecifier.text);
    }
    if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) &&
          node.expression.text === 'require'))
    ) {
      const argument = node.arguments[0];
      if (argument && ts.isStringLiteral(argument)) {
        check(argument.text);
      } else {
        issues.push(`${file}: dynamic import cannot be checked`);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return issues;
}

describe('architecture boundaries', () => {
  it('rejects inward-layer, provider and cross-context private imports', () => {
    const issues = sourceFiles(sourceRoot).flatMap((file) =>
      violations(file, readFileSync(file, 'utf8')),
    );
    expect(issues).toEqual([]);
  });

  it('detects representative forbidden dependencies rather than silently accepting them', () => {
    const domain = join(sourceRoot, 'contexts', 'tenant', 'domain', 'model.ts');
    const application = join(
      sourceRoot,
      'contexts',
      'tenant',
      'application',
      'service.ts',
    );
    expect(
      violations(domain, "import { x } from '@nestjs/common';"),
    ).toHaveLength(1);
    expect(
      violations(
        application,
        "import { x } from '../infrastructure/repository';",
      ),
    ).toHaveLength(1);
    expect(
      violations(
        application,
        "import { x } from '../../identity-access/infrastructure/store';",
      ),
    ).toHaveLength(2);
    expect(
      violations(
        application,
        "import { x } from '../../identity-access/contracts/public';",
      ),
    ).toHaveLength(0);
  });

  it('requires a tenant scope for tenant transactions at the type boundary', () => {
    const fixture = join(sourceRoot, '__tenant_scope_fixture__.ts');
    const content = [
      "import { TenantTransactionPort } from './shared/application/persistence/persistence-ports';",
      'declare const port: TenantTransactionPort;',
      'void port.inTenantTransaction(undefined, async () => undefined);',
    ].join('\n');
    const options: ts.CompilerOptions = {
      strict: true,
      noEmit: true,
      skipLibCheck: true,
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      target: ts.ScriptTarget.ES2022,
    };
    const host = ts.createCompilerHost(options);
    const originalGetSourceFile = host.getSourceFile.bind(host);
    host.getSourceFile = (
      name,
      languageVersion,
      onError,
      shouldCreateNewSourceFile,
    ) =>
      resolve(name) === fixture
        ? ts.createSourceFile(name, content, languageVersion, true)
        : originalGetSourceFile(
            name,
            languageVersion,
            onError,
            shouldCreateNewSourceFile,
          );
    const program = ts.createProgram([fixture], options, host);
    expect(
      ts
        .getPreEmitDiagnostics(program)
        .some((diagnostic) => diagnostic.code === 2345),
    ).toBe(true);
  });
});
