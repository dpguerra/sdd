import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import ts from 'typescript';
import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

export interface ArchitectureFinding {
  readonly source: string;
  readonly line: number;
  readonly boundary: 'domain' | 'application';
  readonly prohibitedSpecifier: string;
  readonly remediation: string;
}

export interface ArchitectureCertificationResult {
  readonly passed: boolean;
  readonly findings: readonly ArchitectureFinding[];
}

const forbiddenFrameworkSpecifier =
  /^(?:@nestjs\/|@prisma\/|pg(?:\/|$)|redis(?:\/|$)|ioredis(?:\/|$)|amqplib(?:\/|$)|kafkajs(?:\/|$)|fastify(?:\/|$)|.*gateway.*(?:admin|sdk)|.*provider.*(?:sdk|adapter))/i;

function sourceFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...sourceFiles(path));
    } else if (entry.name.endsWith('.ts')) {
      files.push(path);
    }
  }
  return files;
}

export function certifySourceText(
  sourcePath: string,
  text: string,
): readonly ArchitectureFinding[] {
  const absolute = resolve(sourcePath);
  const portable = absolute.split(sep).join('/');
  const parts = portable.split('/');
  const contextIndex = parts.lastIndexOf('contexts');
  const context = contextIndex >= 0 ? parts[contextIndex + 1] : undefined;
  const layer = contextIndex >= 0 ? parts[contextIndex + 2] : undefined;
  if (layer !== 'domain' && layer !== 'application') return [];

  const source = ts.createSourceFile(
    absolute,
    text,
    ts.ScriptTarget.Latest,
    true,
  );
  const findings: ArchitectureFinding[] = [];

  function checkSpecifier(specifier: string, line: number): void {
    if (layer === 'domain' && forbiddenFrameworkSpecifier.test(specifier)) {
      findings.push({
        source: sourcePath,
        line,
        boundary: 'domain',
        prohibitedSpecifier: specifier,
        remediation:
          'Move the vendor/framework dependency behind an inward-owned Application port and Infrastructure adapter.',
      });
      return;
    }
    if (
      layer === 'application' &&
      forbiddenFrameworkSpecifier.test(specifier)
    ) {
      findings.push({
        source: sourcePath,
        line,
        boundary: 'application',
        prohibitedSpecifier: specifier,
        remediation:
          'Depend on an inward-owned capability port; keep concrete infrastructure in Infrastructure adapters.',
      });
      return;
    }
    if (specifier.startsWith('.')) {
      const target = resolve(dirname(absolute), specifier).split(sep).join('/');
      const targetParts = target.split('/');
      const targetContextIndex = targetParts.lastIndexOf('contexts');
      const targetContext =
        targetContextIndex >= 0
          ? targetParts[targetContextIndex + 1]
          : undefined;
      const targetLayer =
        targetContextIndex >= 0
          ? targetParts[targetContextIndex + 2]
          : undefined;
      if (
        layer === 'domain' &&
        ['application', 'presentation', 'infrastructure'].includes(
          targetLayer ?? '',
        )
      ) {
        findings.push({
          source: sourcePath,
          line,
          boundary: 'domain',
          prohibitedSpecifier: specifier,
          remediation:
            'Domain code must be pure and may not import outward application, presentation or infrastructure layers.',
        });
      } else if (
        layer === 'application' &&
        ['presentation', 'infrastructure'].includes(targetLayer ?? '')
      ) {
        findings.push({
          source: sourcePath,
          line,
          boundary: 'application',
          prohibitedSpecifier: specifier,
          remediation:
            'Application code may depend only inward and on inward-owned ports.',
        });
      } else if (
        context &&
        targetContext &&
        context !== targetContext &&
        targetParts[targetContextIndex + 2] !== 'contracts'
      ) {
        findings.push({
          source: sourcePath,
          line,
          boundary: layer === 'domain' ? 'domain' : 'application',
          prohibitedSpecifier: specifier,
          remediation:
            'Import only public contracts across bounded contexts, never private implementation.',
        });
      }
    }
  }

  function visit(node: ts.Node): void {
    if (
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const line =
        source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
      checkSpecifier(node.moduleSpecifier.text, line);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return findings;
}

export function certifyArchitecture(
  root: string,
): ArchitectureCertificationResult {
  if (!statSync(root).isDirectory()) {
    throw new ValidationError(
      'Architecture certification root must be a directory.',
    );
  }
  const findings = sourceFiles(root).flatMap((file) =>
    certifySourceText(file, readFileSync(file, 'utf8')),
  );
  return {
    passed: findings.length === 0,
    findings: Object.freeze(findings),
  };
}
